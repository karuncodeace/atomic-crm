-- New lead pipeline (18 stages): New, Not Answered, Callback, Connected,
-- Interested, Not Interested, Discovery Meeting Scheduled, Discovery
-- Completed, Demo Preparation, Demo Scheduled, Demo Completed, Proposal
-- Preparation, Proposal Shared, Negotiation, Awaiting Client Confirmation,
-- Won, Lost, Future Opportunity.
--
-- Contact status keeps mirroring the lead stage, now for every stage. The
-- calling lists keep working as before: the daily call list holds New leads
-- only, Follow-ups lists Callback / Not Answered and now Future Opportunity.
-- Existing stage values are all kept, so no lead needs remapping.

CREATE OR REPLACE FUNCTION "public"."sync_contact_status_to_deals"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
    if new.status is null
        or new.status is not distinct from old.status
        or not (new.status = any (array[
            'new',
            'not_answered',
            'callback',
            'connected',
            'interested',
            'not_interested',
            'discovery_meeting_scheduled',
            'discovery_completed',
            'demo_preparation',
            'demo_scheduled',
            'demo_completed',
            'proposal_preparation',
            'proposal_shared',
            'negotiation',
            'awaiting_client_confirmation',
            'won',
            'lost',
            'future_opportunity'
        ])) then
        return new;
    end if;

    update public.deals d
    set stage = new.status, updated_at = now()
    where d.archived_at is null
      and new.id = any (d.contact_ids)
      and d.stage is distinct from new.status;

    return new;
end;
$$;

CREATE OR REPLACE FUNCTION "public"."sync_deal_stage_to_contacts"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
    if new.archived_at is not null
        or not (new.stage = any (array[
            'new',
            'not_answered',
            'callback',
            'connected',
            'interested',
            'not_interested',
            'discovery_meeting_scheduled',
            'discovery_completed',
            'demo_preparation',
            'demo_scheduled',
            'demo_completed',
            'proposal_preparation',
            'proposal_shared',
            'negotiation',
            'awaiting_client_confirmation',
            'won',
            'lost',
            'future_opportunity'
        ])) then
        return new;
    end if;
    if tg_op = 'UPDATE' and new.stage is not distinct from old.stage then
        return new;
    end if;

    update public.contacts c
    set status = new.stage
    where c.id = any (new.contact_ids)
      and c.status is distinct from new.stage;

    return new;
end;
$$;

CREATE OR REPLACE FUNCTION "public"."sync_contact_status_to_call_queue"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_lead_stage text;
begin
    if new.lead_stage is null or new.status is not distinct from old.status then
        return new;
    end if;

    v_lead_stage := case new.status
        when 'interested' then 'interested'
        when 'not_interested' then 'not_interested'
        when 'callback' then 'in_progress'
        when 'not_answered' then
            case when new.lead_stage = 'recycled' then 'recycled' else 'in_progress' end
        when 'new' then
            case when new.lead_stage in ('new', 'queued') then new.lead_stage else 'queued' end
    end;
    if v_lead_stage is null then
        return new;
    end if;

    update public.contacts
    set lead_stage = v_lead_stage
    where id = new.id
      and lead_stage is distinct from v_lead_stage;

    -- The daily queue holds New leads only: any other stage leaves it
    -- (Callback / Not answered / Future opportunity are worked from the
    -- Follow-ups page).
    if new.status is not null and new.status <> 'new' then
        update public.call_assignments
        set status = 'done', done_at = now()
        where contact_id = new.id
          and status = 'open';
    end if;

    return new;
end;
$$;

CREATE OR REPLACE FUNCTION "public"."assign_daily_calls"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_settings jsonb := public.call_engine_settings();
    v_bde_quota integer := greatest(coalesce((v_settings->>'dailyCallQuota')::integer, 25), 0);
    v_manager_quota integer := greatest(coalesce((v_settings->>'managerDailyCallQuota')::integer, 10), 0);
    v_quota integer;
    v_tz text := coalesce(v_settings->>'timezone', 'Asia/Kolkata');
    v_today date := (timezone(v_tz, now()))::date;
    v_dow integer := extract(isodow from v_today)::integer;
    v_working jsonb := coalesce(v_settings->'workingDays', '[1,2,3,4,5]'::jsonb);
    v_sales record;
    v_open_count integer;
    v_slots integer;
    v_contact record;
    v_deal_id bigint;
    v_new_id bigint;
    v_assigned_total integer := 0;
    v_sales_count integer := 0;
begin
    if coalesce(auth.role(), '') <> 'service_role' and public.crm_role() is null then
        raise exception 'Not authorized' using errcode = '42501';
    end if;

    if not (v_working @> to_jsonb(v_dow)) then
        return jsonb_build_object(
            'date', v_today,
            'skipped', true,
            'reason', 'non_working_day',
            'assigned', 0
        );
    end if;

    -- The daily queue only holds New leads. Leftover calls whose lead has
    -- since moved to any other stage leave the queue before the leftovers
    -- are counted against the cap.
    update public.call_assignments a
    set status = 'done', done_at = now()
    from public.contacts c
    where a.status = 'open'
      and c.id = a.contact_id
      and (coalesce(c.do_not_contact, false)
          or c.lead_stage in ('interested', 'not_interested', 'recycled')
          or coalesce(c.status, 'new') <> 'new');

    for v_sales in
        select s.id, s.role
        from public.sales s
        where not s.disabled
          and s.role in ('bde', 'manager')
        order by case when s.role = 'bde' then 0 else 1 end, s.id
    loop
        v_sales_count := v_sales_count + 1;
        v_quota := case
            when v_sales.role = 'manager' then v_manager_quota
            else v_bde_quota
        end;

        -- Carry leftover open assignments into today's cap (do not re-insert).
        select count(*)::integer into v_open_count
        from public.call_assignments a
        where a.sales_id = v_sales.id
          and a.status = 'open';

        v_slots := greatest(v_quota - v_open_count, 0);
        if v_slots = 0 then
            continue;
        end if;

        -- Fill with new / queued leads: unassigned pool OR already owned by
        -- this dialer (import pre-assigns BDEs, so those must still dial).
        for v_contact in
            select c.id, c.company_id
            from public.contacts c
            where (c.assigned_to is null or c.assigned_to = v_sales.id)
              and coalesce(c.do_not_contact, false) = false
              and c.lead_stage in ('new', 'queued')
              and coalesce(c.status, 'new') = 'new'
              and not exists (
                  select 1 from public.call_assignments a
                  where a.contact_id = c.id
                    and a.status = 'open'
              )
            order by case when c.assigned_to = v_sales.id then 0 else 1 end,
                     c.first_seen nulls last, c.id
            limit v_slots
            for update skip locked
        loop
            -- Claim the lead: the dialer now owns it, so its callbacks come
            -- back to the same person and no one else is handed it.
            update public.contacts
            set assigned_to = v_sales.id,
                sales_id = v_sales.id,
                assigned_at = coalesce(assigned_at, now()),
                lead_stage = case
                    when lead_stage = 'new' then 'queued'
                    else lead_stage
                end
            where id = v_contact.id;

            -- The company / deal follow the first dialer to claim one of its
            -- leads, unless another active dialer already owns them.
            update public.companies co
            set sales_id = v_sales.id
            where co.id = v_contact.company_id
              and not exists (
                  select 1 from public.sales s
                  where s.id = co.sales_id
                    and not s.disabled
                    and s.role in ('bde', 'manager')
              );

            update public.deals d
            set sales_id = v_sales.id
            where d.company_id = v_contact.company_id
              and d.archived_at is null
              and v_contact.id = any (d.contact_ids)
              and not exists (
                  select 1 from public.sales s
                  where s.id = d.sales_id
                    and not s.disabled
                    and s.role in ('bde', 'manager')
              );

            select d.id into v_deal_id
            from public.deals d
            where d.company_id = v_contact.company_id
              and d.archived_at is null
              and v_contact.id = any (d.contact_ids)
            order by d.id
            limit 1;

            insert into public.call_assignments (
                assignment_date, sales_id, contact_id, company_id, deal_id, status
            ) values (
                v_today, v_sales.id, v_contact.id, v_contact.company_id, v_deal_id, 'open'
            )
            on conflict (sales_id, contact_id, assignment_date) do nothing
            returning id into v_new_id;

            if v_new_id is not null then
                v_assigned_total := v_assigned_total + 1;
                v_slots := v_slots - 1;
                v_new_id := null;
            end if;
            exit when v_slots <= 0;
        end loop;
    end loop;

    return jsonb_build_object(
        'date', v_today,
        'skipped', false,
        'sales_processed', v_sales_count,
        'assigned', v_assigned_total,
        'quota', v_bde_quota,
        'manager_quota', v_manager_quota
    );
end;
$$;

-- A stage list saved from the Settings page overrides the app defaults:
-- replace it (and the matching contact statuses) with the new pipeline.
update public.configuration
set config = jsonb_set(config, '{dealStages}', '[{"value": "new", "label": "New"}, {"value": "not_answered", "label": "Not Answered"}, {"value": "callback", "label": "Callback"}, {"value": "connected", "label": "Connected"}, {"value": "interested", "label": "Interested"}, {"value": "not_interested", "label": "Not Interested"}, {"value": "discovery_meeting_scheduled", "label": "Discovery Meeting Scheduled"}, {"value": "discovery_completed", "label": "Discovery Completed"}, {"value": "demo_preparation", "label": "Demo Preparation"}, {"value": "demo_scheduled", "label": "Demo Scheduled"}, {"value": "demo_completed", "label": "Demo Completed"}, {"value": "proposal_preparation", "label": "Proposal Preparation"}, {"value": "proposal_shared", "label": "Proposal Shared"}, {"value": "negotiation", "label": "Negotiation"}, {"value": "awaiting_client_confirmation", "label": "Awaiting Client Confirmation"}, {"value": "won", "label": "Won"}, {"value": "lost", "label": "Lost"}, {"value": "future_opportunity", "label": "Future Opportunity"}]'::jsonb)
where config ? 'dealStages';

update public.configuration
set config = jsonb_set(config, '{noteStatuses}', '[{"value": "new", "label": "New", "color": "#7dbde8"}, {"value": "not_answered", "label": "Not Answered", "color": "#b0b0b0"}, {"value": "callback", "label": "Callback", "color": "#e8cb7d"}, {"value": "connected", "label": "Connected", "color": "#7dd3e8"}, {"value": "interested", "label": "Interested", "color": "#a4e87d"}, {"value": "not_interested", "label": "Not Interested", "color": "#e88b7d"}, {"value": "discovery_meeting_scheduled", "label": "Discovery Meeting Scheduled", "color": "#b39ddb"}, {"value": "discovery_completed", "label": "Discovery Completed", "color": "#9575cd"}, {"value": "demo_preparation", "label": "Demo Preparation", "color": "#f8bbd0"}, {"value": "demo_scheduled", "label": "Demo Scheduled", "color": "#f48fb1"}, {"value": "demo_completed", "label": "Demo Completed", "color": "#ec6f9d"}, {"value": "proposal_preparation", "label": "Proposal Preparation", "color": "#ffcc80"}, {"value": "proposal_shared", "label": "Proposal Shared", "color": "#ffb74d"}, {"value": "negotiation", "label": "Negotiation", "color": "#ff8a65"}, {"value": "awaiting_client_confirmation", "label": "Awaiting Client Confirmation", "color": "#ffd54f"}, {"value": "won", "label": "Won", "color": "#4caf50"}, {"value": "lost", "label": "Lost", "color": "#e57373"}, {"value": "future_opportunity", "label": "Future Opportunity", "color": "#90a4ae"}]'::jsonb)
where config ? 'noteStatuses';
