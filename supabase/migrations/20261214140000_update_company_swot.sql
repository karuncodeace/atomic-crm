-- Any CRM role (including super_admin) can set SWOT on a company they can see.
-- Keeps company edit RLS strict; SWOT is a shared team field.

CREATE OR REPLACE FUNCTION "public"."update_company_swot"(
    "p_company_id" bigint,
    "p_swot_analysis" text
) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
    if public.crm_role() is null then
        raise exception 'Not authorized' using errcode = '42501';
    end if;

    if not exists (
        select 1
        from public.companies c
        where c.id = p_company_id
          and (
              (select public.crm_can_read_all())
              or c.sales_id = (select public.current_sales_id())
              or exists (
                  select 1
                  from public.contacts ct
                  where ct.company_id = c.id
                    and ct.assigned_to = (select public.current_sales_id())
              )
          )
    ) then
        raise exception 'Not authorized' using errcode = '42501';
    end if;

    update public.companies
    set swot_analysis = nullif(trim(coalesce(p_swot_analysis, '')), '')
    where id = p_company_id;
end;
$$;

revoke all on function public.update_company_swot(bigint, text) from public, anon;
grant all on function public.update_company_swot(bigint, text) to authenticated;
grant all on function public.update_company_swot(bigint, text) to service_role;
