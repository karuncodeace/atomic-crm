-- Tasks are only ever assigned to an active BDE or manager. Leads can be
-- imported (and owned) by anyone, e.g. an admin, so every task write maps a
-- non-eligible assignee to null (unassigned) instead of failing.

CREATE OR REPLACE FUNCTION "public"."task_assignee"("p_sales_id" bigint) RETURNS bigint
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
    select s.id
    from public.sales s
    where s.id = p_sales_id
      and s.role in ('bde', 'manager')
      and s.disabled is not true;
$$;

CREATE OR REPLACE FUNCTION "public"."enforce_task_assignee"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
    new.sales_id = public.task_assignee(new.sales_id);
    return new;
end;
$$;

create or replace trigger enforce_task_assignee
    before insert or update of sales_id on public.tasks
    for each row execute function public.enforce_task_assignee();

-- Callback tasks go to the first BDE / manager among the lead owner, the
-- contact's assignee, the contact owner and the user moving the lead.
CREATE OR REPLACE FUNCTION "public"."create_callback_task"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_tz text := coalesce(public.call_engine_settings()->>'timezone', 'Asia/Kolkata');
    v_contact_id bigint;
    v_due timestamp with time zone;
    v_contact_assigned_to bigint;
    v_contact_sales_id bigint;
begin
    if new.stage is distinct from 'callback' or new.archived_at is not null then
        return new;
    end if;
    if tg_op = 'UPDATE' and old.stage is not distinct from 'callback' then
        return new;
    end if;

    select c.id, c.next_attempt_at, c.assigned_to, c.sales_id
    into v_contact_id, v_due, v_contact_assigned_to, v_contact_sales_id
    from public.contacts c
    where c.id = any (new.contact_ids)
    order by c.is_primary desc nulls last, array_position(new.contact_ids, c.id)
    limit 1;

    if v_contact_id is null then
        return new;
    end if;

    if exists (
        select 1 from public.tasks t
        where t.contact_id = v_contact_id
          and t.done_date is null
          and t.type = 'call'
    ) then
        return new;
    end if;

    if v_due is null or v_due < now() then
        v_due := (public.add_working_days((timezone(v_tz, now()))::date, 1)::text || ' 10:00:00')::timestamp
            at time zone v_tz;
    end if;

    insert into public.tasks (contact_id, type, text, due_date, sales_id)
    values (
        v_contact_id,
        'call',
        concat_ws(' ', 'Call back', new.name),
        v_due,
        coalesce(
            public.task_assignee(new.sales_id),
            public.task_assignee(v_contact_assigned_to),
            public.task_assignee(v_contact_sales_id),
            public.task_assignee(public.current_sales_id())
        )
    );

    return new;
end;
$$;

-- Open tasks already assigned to someone else (admin, super admin, disabled
-- user) move to the contact's BDE / manager, or become unassigned.
update public.tasks t
set sales_id = coalesce(
        public.task_assignee(c.assigned_to),
        public.task_assignee(c.sales_id)
    )
from public.contacts c
where c.id = t.contact_id
  and t.done_date is null
  and t.sales_id is not null
  and public.task_assignee(t.sales_id) is null;

revoke all on function public.task_assignee(bigint) from public, anon;
grant all on function public.task_assignee(bigint) to authenticated;
grant all on function public.task_assignee(bigint) to service_role;
revoke all on function public.enforce_task_assignee() from public, anon;
grant all on function public.enforce_task_assignee() to authenticated;
grant all on function public.enforce_task_assignee() to service_role;
