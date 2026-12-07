-- Fourth sales role: super_admin (CEO/COO). Org-wide read, no writes.
-- Optional passwordless "view as" via sales_impersonations + current_sales_id().

-- Widen the role check
alter table public.sales drop constraint if exists sales_role_check;
alter table public.sales
  add constraint sales_role_check
  check (role in ('admin', 'manager', 'bde', 'super_admin'));

-- Who a super_admin is currently viewing as (one row per actor).
create table if not exists public.sales_impersonations (
  actor_user_id uuid primary key references auth.users (id) on delete cascade,
  target_sales_id bigint not null references public.sales (id) on delete cascade,
  created_at timestamp with time zone not null default now()
);

alter table public.sales_impersonations enable row level security;

-- Actor's real role (ignores impersonation).
create or replace function public.crm_actor_role()
returns text
language sql
stable
security definer
set search_path to ''
as $$
  select role from public.sales where user_id = auth.uid() and not disabled;
$$;

create or replace function public.crm_is_impersonating()
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (
    select 1
    from public.sales_impersonations i
    where i.actor_user_id = auth.uid()
      and public.crm_actor_role() = 'super_admin'
  );
$$;

-- Org-wide read: admins always; super_admin only when not viewing-as someone.
create or replace function public.crm_can_read_all()
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(
    public.crm_actor_role() = 'admin'
      or (
        public.crm_actor_role() = 'super_admin'
        and not public.crm_is_impersonating()
      ),
    false
  );
$$;

-- Mutations: never for super_admin (even while impersonating).
create or replace function public.crm_can_write()
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(public.crm_actor_role() in ('admin', 'manager', 'bde'), false);
$$;

-- Keep crm_role() as the actor's real role (is_manager / canAccess stay correct).
create or replace function public.crm_role()
returns text
language sql
stable
security definer
set search_path to ''
as $$
  select public.crm_actor_role();
$$;

-- When a super_admin is impersonating, RLS ownership uses the target sales id.
create or replace function public.current_sales_id()
returns bigint
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(
    (
      select i.target_sales_id
      from public.sales_impersonations i
      where i.actor_user_id = auth.uid()
        and public.crm_actor_role() = 'super_admin'
    ),
    (select id from public.sales where user_id = auth.uid() and not disabled)
  );
$$;

create or replace function public.start_impersonation(p_target_sales_id bigint)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_target public.sales%rowtype;
begin
  if public.crm_actor_role() is distinct from 'super_admin' then
    raise exception 'Only super admins can impersonate' using errcode = '42501';
  end if;
  if p_target_sales_id is null then
    raise exception 'target_sales_id is required' using errcode = '22023';
  end if;

  select * into v_target from public.sales where id = p_target_sales_id;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
  if v_target.disabled then
    raise exception 'Cannot impersonate a disabled user' using errcode = '22023';
  end if;
  if v_target.user_id = auth.uid() then
    raise exception 'Cannot impersonate yourself' using errcode = '22023';
  end if;

  insert into public.sales_impersonations (actor_user_id, target_sales_id)
  values (auth.uid(), p_target_sales_id)
  on conflict (actor_user_id) do update
    set target_sales_id = excluded.target_sales_id,
        created_at = now();

  return jsonb_build_object(
    'target_sales_id', v_target.id,
    'first_name', v_target.first_name,
    'last_name', v_target.last_name,
    'role', v_target.role,
    'email', v_target.email
  );
end;
$$;

create or replace function public.stop_impersonation()
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if public.crm_actor_role() is distinct from 'super_admin' then
    raise exception 'Only super admins can stop impersonation' using errcode = '42501';
  end if;
  delete from public.sales_impersonations where actor_user_id = auth.uid();
end;
$$;

create or replace function public.get_impersonation()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_target public.sales%rowtype;
begin
  if public.crm_actor_role() is distinct from 'super_admin' then
    return null;
  end if;

  select s.* into v_target
  from public.sales_impersonations i
  join public.sales s on s.id = i.target_sales_id
  where i.actor_user_id = auth.uid();

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'target_sales_id', v_target.id,
    'first_name', v_target.first_name,
    'last_name', v_target.last_name,
    'role', v_target.role,
    'email', v_target.email
  );
end;
$$;

-- Dashboard: super_admin sees the full team when not viewing-as someone.
CREATE OR REPLACE FUNCTION "public"."dashboard_stats"("p_from" "date" DEFAULT NULL::"date", "p_to" "date" DEFAULT NULL::"date") RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_role text := public.crm_role();
    v_me bigint := public.current_sales_id();
    v_team boolean;
    v_settings jsonb := public.call_engine_settings();
    v_tz text := coalesce(v_settings->>'timezone', 'Asia/Kolkata');
    v_bde_quota integer := greatest(coalesce((v_settings->>'dailyCallQuota')::integer, 25), 0);
    v_manager_quota integer := greatest(coalesce((v_settings->>'managerDailyCallQuota')::integer, 10), 0);
    v_today date := (timezone(v_tz, now()))::date;
    v_month date := date_trunc('month', v_today)::date;
    v_from date := (date_trunc('month', v_today) - interval '5 months')::date;
    -- Call activity chart range: p_from..p_to (default the last 14 days),
    -- never past today and at most 92 days long
    v_days_to date := least(coalesce(p_to, v_today), v_today);
    v_days_from date := coalesce(p_from, least(coalesce(p_to, v_today), v_today) - 13);
    v_result jsonb;
    v_target_role text;
begin
    if v_role is null then
        raise exception 'Not authorized' using errcode = '42501';
    end if;
    if v_days_from > v_days_to then
        v_days_from := v_days_to;
    end if;
    if v_days_to - v_days_from > 91 then
        v_days_from := v_days_to - 91;
    end if;
    -- While impersonating, scope like the target user.
    if public.crm_is_impersonating() then
        select s.role into v_target_role from public.sales s where s.id = v_me;
        v_team := coalesce(v_target_role in ('admin', 'manager'), false);
    else
        v_team := v_role in ('admin', 'manager', 'super_admin');
    end if;

    with people as (
        select s.id, s.first_name, s.last_name, s.role, s.avatar,
            case when s.role = 'manager' then v_manager_quota else v_bde_quota end as target
        from public.sales s
        where not s.disabled
          and s.role in ('bde', 'manager')
          and (v_team or s.id = v_me)
    ),
    logs as (
        select l.sales_id, l.outcome, (timezone(v_tz, l.created_at))::date as day
        from public.call_logs l
        where l.sales_id in (select id from people)
          and l.created_at >= (least(v_from, v_days_from)::timestamp at time zone v_tz)
    ),
    per_person as (
        select p.id, p.first_name, p.last_name, p.role, p.avatar, p.target,
            count(l.*) filter (where l.day = v_today) as calls_today,
            count(l.*) filter (where l.day = v_today and l.outcome <> 'no_answer') as connected_today,
            count(l.*) filter (where l.day = v_today and l.outcome = 'interested') as interested_today,
            count(l.*) filter (where l.day >= v_month) as calls_month,
            count(l.*) filter (where l.day >= v_month and l.outcome <> 'no_answer') as connected_month,
            count(l.*) filter (where l.day >= v_month and l.outcome = 'interested') as interested_month,
            (select count(*) from public.call_assignments a
                where a.sales_id = p.id and a.status = 'open') as open_calls,
            (select count(*) from public.deals d
                where d.sales_id = p.id and d.archived_at is null) as leads
        from people p
            left join logs l on l.sales_id = p.id
        group by p.id, p.first_name, p.last_name, p.role, p.avatar, p.target
    ),
    months as (
        select m::date as month,
            count(l.*) as calls,
            count(l.*) filter (where l.outcome <> 'no_answer') as connected,
            count(l.*) filter (where l.outcome = 'interested') as interested
        from generate_series(v_from, v_month, interval '1 month') as m
            left join logs l on date_trunc('month', l.day) = m
        group by m
    ),
    days as (
        select d::date as day,
            count(l.*) as calls,
            count(l.*) filter (where l.outcome <> 'no_answer') as connected,
            count(l.*) filter (where l.outcome = 'interested') as interested
        from generate_series(v_days_from, v_days_to, interval '1 day') as d
            left join logs l on l.day = d::date
        group by d
    ),
    day_people as (
        select l.day, l.sales_id,
            count(*) as calls,
            count(*) filter (where l.outcome <> 'no_answer') as connected,
            count(*) filter (where l.outcome = 'interested') as interested
        from logs l
        where l.day between v_days_from and v_days_to
        group by l.day, l.sales_id
    ),
    scoped_deals as (
        select d.stage
        from public.deals d
        where d.archived_at is null
          and (v_team or d.sales_id = v_me)
    )
    select jsonb_build_object(
        'scope', case when v_team then 'team' else 'self' end,
        'today', v_today,
        'target', coalesce((select sum(target) from people), 0),
        'calls_today', coalesce((select sum(calls_today) from per_person), 0),
        'connected_today', coalesce((select sum(connected_today) from per_person), 0),
        'interested_today', coalesce((select sum(interested_today) from per_person), 0),
        'open_calls', coalesce((select sum(open_calls) from per_person), 0),
        'outcomes_today', (
            select jsonb_build_object(
                'interested', count(*) filter (where outcome = 'interested'),
                'callback', count(*) filter (where outcome = 'callback'),
                'no_answer', count(*) filter (where outcome = 'no_answer'),
                'not_interested', count(*) filter (where outcome = 'not_interested'))
            from logs where day = v_today),
        'months', (select coalesce(jsonb_agg(jsonb_build_object(
                'month', month, 'calls', calls, 'connected', connected, 'interested', interested)
                order by month), '[]'::jsonb) from months),
        'days', (select coalesce(jsonb_agg(jsonb_build_object(
                'day', dd.day, 'calls', dd.calls, 'connected', dd.connected, 'interested', dd.interested,
                'people', (select coalesce(jsonb_agg(jsonb_build_object(
                        'id', dp.sales_id, 'calls', dp.calls, 'connected', dp.connected,
                        'interested', dp.interested) order by dp.sales_id), '[]'::jsonb)
                    from day_people dp where dp.day = dd.day))
                order by dd.day), '[]'::jsonb) from days dd),
        'stages', (select coalesce(jsonb_object_agg(stage, n), '{}'::jsonb)
            from (select stage, count(*) as n from scoped_deals group by stage) s),
        'leads_total', (select count(*) from scoped_deals),
        'callbacks_due', (
            select count(*) from public.contacts c
            where c.status = 'callback'
              and (c.next_attempt_at is null or (timezone(v_tz, c.next_attempt_at))::date <= v_today)
              and (v_team or c.assigned_to = v_me)),
        'overdue_tasks', (
            select count(*) from public.tasks t
            where t.done_date is null
              and t.due_date < (v_today::timestamp at time zone v_tz)
              and (v_team or t.sales_id = v_me)),
        'pending_brochures', case when v_team then (
            select count(*) from public.brochures b where b.status = 'pending') end,
        'team', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', id, 'first_name', first_name, 'last_name', last_name,
                'role', role, 'avatar', avatar, 'target', target,
                'calls_today', calls_today, 'connected_today', connected_today,
                'interested_today', interested_today, 'open_calls', open_calls,
                'calls_month', calls_month, 'connected_month', connected_month,
                'interested_month', interested_month, 'leads', leads)
                order by calls_today desc, first_name), '[]'::jsonb) from per_person)
    ) into v_result;

    return v_result;
end;
$$;

-- RLS: org-wide read for super_admin; writes require crm_can_write().
-- Companies
drop policy if exists "Enable read access for authenticated users" on public.companies;
create policy "Enable read access for authenticated users" on public.companies for select to authenticated using ((select public.crm_can_read_all()) or sales_id = (select public.current_sales_id()) or exists (select 1 from public.contacts c where c.company_id = companies.id and c.assigned_to = (select public.current_sales_id())));
drop policy if exists "Enable insert for authenticated users only" on public.companies;
create policy "Enable insert for authenticated users only" on public.companies for insert to authenticated with check (public.crm_can_write());
drop policy if exists "Enable update for authenticated users only" on public.companies;
create policy "Enable update for authenticated users only" on public.companies for update to authenticated using (((select public.crm_role()) = 'admin' or sales_id = (select public.current_sales_id()) or exists (select 1 from public.contacts c where c.company_id = companies.id and c.assigned_to = (select public.current_sales_id()))) and public.crm_can_write()) with check (public.crm_can_write());
drop policy if exists "Company Delete Policy" on public.companies;
create policy "Company Delete Policy" on public.companies for delete to authenticated using (((select public.crm_role()) = 'admin' or sales_id = (select public.current_sales_id()) or exists (select 1 from public.contacts c where c.company_id = companies.id and c.assigned_to = (select public.current_sales_id()))) and public.crm_can_write());

-- Contacts
drop policy if exists "Enable read access for authenticated users" on public.contacts;
create policy "Enable read access for authenticated users" on public.contacts for select to authenticated using ((select public.crm_can_read_all()) or assigned_to = (select public.current_sales_id()) or (assigned_to is null and sales_id = (select public.current_sales_id())));
drop policy if exists "Enable insert for authenticated users only" on public.contacts;
create policy "Enable insert for authenticated users only" on public.contacts for insert to authenticated with check (public.crm_can_write());
drop policy if exists "Enable update for authenticated users only" on public.contacts;
create policy "Enable update for authenticated users only" on public.contacts for update to authenticated using (((select public.crm_role()) = 'admin' or assigned_to = (select public.current_sales_id()) or (assigned_to is null and sales_id = (select public.current_sales_id()))) and public.crm_can_write()) with check (public.crm_can_write());
drop policy if exists "Contact Delete Policy" on public.contacts;
create policy "Contact Delete Policy" on public.contacts for delete to authenticated using (((select public.crm_role()) = 'admin' or assigned_to = (select public.current_sales_id()) or (assigned_to is null and sales_id = (select public.current_sales_id()))) and public.crm_can_write());

-- Contact notes
drop policy if exists "Enable read access for authenticated users" on public.contact_notes;
create policy "Enable read access for authenticated users" on public.contact_notes for select to authenticated using ((select public.crm_can_read_all()) or exists (select 1 from public.contacts c where c.id = contact_notes.contact_id));
drop policy if exists "Enable insert for authenticated users only" on public.contact_notes;
create policy "Enable insert for authenticated users only" on public.contact_notes for insert to authenticated with check (public.crm_can_write());
drop policy if exists "Contact Notes Update policy" on public.contact_notes;
create policy "Contact Notes Update policy" on public.contact_notes for update to authenticated using (((select public.crm_role()) = 'admin' or exists (select 1 from public.contacts c where c.id = contact_notes.contact_id)) and public.crm_can_write());
drop policy if exists "Contact Notes Delete Policy" on public.contact_notes;
create policy "Contact Notes Delete Policy" on public.contact_notes for delete to authenticated using (((select public.crm_role()) = 'admin' or exists (select 1 from public.contacts c where c.id = contact_notes.contact_id)) and public.crm_can_write());

-- Deals
drop policy if exists "Enable read access for authenticated users" on public.deals;
create policy "Enable read access for authenticated users" on public.deals for select to authenticated using ((select public.crm_can_read_all()) or sales_id = (select public.current_sales_id()));
drop policy if exists "Enable insert for authenticated users only" on public.deals;
create policy "Enable insert for authenticated users only" on public.deals for insert to authenticated with check (public.crm_can_write());
drop policy if exists "Enable update for authenticated users only" on public.deals;
create policy "Enable update for authenticated users only" on public.deals for update to authenticated using (((select public.crm_role()) = 'admin' or sales_id = (select public.current_sales_id())) and public.crm_can_write()) with check (public.crm_can_write());
drop policy if exists "Deals Delete Policy" on public.deals;
create policy "Deals Delete Policy" on public.deals for delete to authenticated using (((select public.crm_role()) = 'admin' or sales_id = (select public.current_sales_id())) and public.crm_can_write());

-- Deal notes
drop policy if exists "Enable read access for authenticated users" on public.deal_notes;
create policy "Enable read access for authenticated users" on public.deal_notes for select to authenticated using ((select public.crm_can_read_all()) or exists (select 1 from public.deals d where d.id = deal_notes.deal_id));
drop policy if exists "Enable insert for authenticated users only" on public.deal_notes;
create policy "Enable insert for authenticated users only" on public.deal_notes for insert to authenticated with check (public.crm_can_write());
drop policy if exists "Deal Notes Update Policy" on public.deal_notes;
create policy "Deal Notes Update Policy" on public.deal_notes for update to authenticated using (((select public.crm_role()) = 'admin' or exists (select 1 from public.deals d where d.id = deal_notes.deal_id)) and public.crm_can_write());
drop policy if exists "Deal Notes Delete Policy" on public.deal_notes;
create policy "Deal Notes Delete Policy" on public.deal_notes for delete to authenticated using (((select public.crm_role()) = 'admin' or exists (select 1 from public.deals d where d.id = deal_notes.deal_id)) and public.crm_can_write());

-- Tags
drop policy if exists "Enable insert for authenticated users only" on public.tags;
create policy "Enable insert for authenticated users only" on public.tags for insert to authenticated with check (public.crm_can_write());
drop policy if exists "Enable update for authenticated users only" on public.tags;
create policy "Enable update for authenticated users only" on public.tags for update to authenticated using (public.crm_can_write());
drop policy if exists "Enable delete for authenticated users only" on public.tags;
create policy "Enable delete for authenticated users only" on public.tags for delete to authenticated using (public.crm_can_write());

-- Tasks
drop policy if exists "Enable read access for authenticated users" on public.tasks;
create policy "Enable read access for authenticated users" on public.tasks for select to authenticated using ((select public.crm_can_read_all()) or sales_id = (select public.current_sales_id()) or exists (select 1 from public.contacts c where c.id = tasks.contact_id));
drop policy if exists "Enable insert for authenticated users only" on public.tasks;
create policy "Enable insert for authenticated users only" on public.tasks for insert to authenticated with check (public.crm_can_write());
drop policy if exists "Task Update Policy" on public.tasks;
create policy "Task Update Policy" on public.tasks for update to authenticated using (((select public.crm_role()) = 'admin' or sales_id = (select public.current_sales_id()) or exists (select 1 from public.contacts c where c.id = tasks.contact_id)) and public.crm_can_write());
drop policy if exists "Task Delete Policy" on public.tasks;
create policy "Task Delete Policy" on public.tasks for delete to authenticated using (((select public.crm_role()) = 'admin' or sales_id = (select public.current_sales_id()) or exists (select 1 from public.contacts c where c.id = tasks.contact_id)) and public.crm_can_write());

-- Import batches
drop policy if exists "Enable insert for managers" on public.import_batches;
create policy "Enable insert for managers" on public.import_batches for insert to authenticated with check (public.crm_can_write());
drop policy if exists "Enable update for managers" on public.import_batches;
create policy "Enable update for managers" on public.import_batches for update to authenticated using (public.crm_can_write()) with check (public.crm_can_write());
drop policy if exists "Enable delete for managers" on public.import_batches;
create policy "Enable delete for managers" on public.import_batches for delete to authenticated using (public.crm_can_write());

-- Call queue / logs / recordings / meetings
drop policy if exists "Enable read for own or managers" on public.call_assignments;
create policy "Enable read for own or managers" on public.call_assignments
    for select to authenticated
    using ((select public.crm_can_read_all()) or sales_id = (select public.current_sales_id()));
drop policy if exists "Enable read for own or managers" on public.call_logs;
create policy "Enable read for own or managers" on public.call_logs
    for select to authenticated
    using ((select public.crm_can_read_all()) or sales_id = (select public.current_sales_id()));

drop policy if exists "Enable read for own, lead owner or admins" on public.call_recordings;
create policy "Enable read for own, lead owner or admins" on public.call_recordings
    for select to authenticated
    using (
        (select public.crm_can_read_all())
        or sales_id = (select public.current_sales_id())
        or exists (select 1 from public.deals d where d.id = call_recordings.deal_id)
    );

drop policy if exists "Enable read for host, booker, lead owner or admins" on public.meetings;
create policy "Enable read for host, booker, lead owner or admins" on public.meetings
    for select to authenticated
    using (
        (select public.crm_can_read_all())
        or host_sales_id = (select public.current_sales_id())
        or created_by = (select public.current_sales_id())
        or exists (select 1 from public.deals d where d.id = meetings.deal_id)
    );

-- Brochures / sectors
drop policy if exists "Enable update for managers" on public.brochures;
create policy "Enable update for managers" on public.brochures for update to authenticated using (public.crm_can_write()) with check (public.crm_can_write());
drop policy if exists "Enable insert for authenticated users only" on public.company_sectors;
create policy "Enable insert for authenticated users only" on public.company_sectors for insert to authenticated with check (public.crm_can_write());

-- Storage attachments: read ok for any role; writes require crm_can_write()
drop policy if exists "Attachments 1mt4rzk_1" on storage.objects;
create policy "Attachments 1mt4rzk_1" on storage.objects for insert to authenticated with check (bucket_id = 'attachments' and public.crm_can_write());

-- Impersonation table: only the actor reads their own row (RPCs are SECURITY DEFINER)
drop policy if exists "Read own impersonation" on public.sales_impersonations;
create policy "Read own impersonation" on public.sales_impersonations
  for select to authenticated
  using (actor_user_id = auth.uid());

revoke all on table public.sales_impersonations from anon, public;
grant select on table public.sales_impersonations to authenticated;
grant all on table public.sales_impersonations to service_role;

revoke all on function public.crm_actor_role() from public, anon;
grant all on function public.crm_actor_role() to authenticated, service_role;
revoke all on function public.crm_is_impersonating() from public, anon;
grant all on function public.crm_is_impersonating() to authenticated, service_role;
revoke all on function public.crm_can_read_all() from public, anon;
grant all on function public.crm_can_read_all() to authenticated, service_role;
revoke all on function public.crm_can_write() from public, anon;
grant all on function public.crm_can_write() to authenticated, service_role;
revoke all on function public.start_impersonation(bigint) from public, anon;
grant all on function public.start_impersonation(bigint) to authenticated, service_role;
revoke all on function public.stop_impersonation() from public, anon;
grant all on function public.stop_impersonation() to authenticated, service_role;
revoke all on function public.get_impersonation() from public, anon;
grant all on function public.get_impersonation() to authenticated, service_role;
