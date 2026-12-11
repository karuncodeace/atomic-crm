-- Leads (deals) marked "Not Interested" are deleted 3 days after the mark.
-- not_interested_at records when the stage became not_interested; an hourly
-- pg_cron job deletes the ones older than 3 days.

alter table public.deals add column if not exists not_interested_at timestamp with time zone;

CREATE OR REPLACE FUNCTION "public"."set_deal_not_interested_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
    if new.stage = 'not_interested' then
        if tg_op = 'INSERT' or old.stage is distinct from 'not_interested' then
            new.not_interested_at = now();
        else
            new.not_interested_at = old.not_interested_at;
        end if;
    else
        new.not_interested_at = null;
    end if;
    return new;
end;
$$;

-- not_interested_at is bookkeeping: it must not bump "Last updated" on its own
CREATE OR REPLACE FUNCTION "public"."set_deal_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
    -- Kanban reordering only shifts index: not a real change of the lead
    if (to_jsonb(new) - 'index' - 'updated_at' - 'not_interested_at') is distinct from (to_jsonb(old) - 'index' - 'updated_at' - 'not_interested_at') then
        new.updated_at = now();
    end if;
    return new;
end;
$$;

create or replace trigger set_deal_not_interested_at
    before insert or update of stage on public.deals
    for each row execute function public.set_deal_not_interested_at();

-- Leads already Not Interested get the full 3 days from now: their real mark
-- date was never recorded.
update public.deals
set not_interested_at = now()
where stage = 'not_interested' and not_interested_at is null;

CREATE OR REPLACE FUNCTION "public"."delete_stale_not_interested_deals"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_count integer;
begin
    delete from public.deals
    where stage = 'not_interested'
      and not_interested_at < now() - interval '3 days';
    get diagnostics v_count = row_count;
    return v_count;
end;
$$;

revoke all on function public.set_deal_not_interested_at() from public, anon;
grant all on function public.set_deal_not_interested_at() to authenticated;
grant all on function public.set_deal_not_interested_at() to service_role;
revoke all on function public.delete_stale_not_interested_deals() from public, anon, authenticated;
grant all on function public.delete_stale_not_interested_deals() to service_role;

do $cron$
begin
  create extension if not exists pg_cron with schema extensions;
  perform cron.unschedule(jobid)
  from cron.job
  where jobname = 'delete-stale-not-interested-deals';
  perform cron.schedule(
    'delete-stale-not-interested-deals',
    '0 * * * *',
    $job$ select public.delete_stale_not_interested_deals(); $job$
  );
exception
  when others then
    raise notice 'pg_cron not available; schedule delete_stale_not_interested_deals manually: %', sqlerrm;
end;
$cron$;
