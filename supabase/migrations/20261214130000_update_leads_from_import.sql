-- Update existing leads from a CSV (e.g. SWOT only). Matches by phone or email;
-- never creates contacts or deals. Non-empty mapped fields overwrite company values.

CREATE OR REPLACE FUNCTION "public"."update_leads_from_import"("p_rows" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_row jsonb;
    v_results jsonb := '[]'::jsonb;
    v_phone text;
    v_email text;
    v_contact_id bigint;
    v_company_id bigint;
    v_updated int := 0;
    v_not_found int := 0;
    v_invalid int := 0;
    v_unchanged int := 0;
begin
    if public.crm_role() is null then
        raise exception 'Not authorized' using errcode = '42501';
    end if;
    if jsonb_typeof(p_rows) is distinct from 'array' then
        raise exception 'p_rows must be an array' using errcode = '22023';
    end if;

    for v_row in select * from jsonb_array_elements(p_rows)
    loop
        v_phone := nullif(trim(v_row->>'phone'), '');
        v_email := nullif(lower(trim(v_row->>'email')), '');
        v_contact_id := null;
        v_company_id := null;

        if v_phone is null and v_email is null then
            v_invalid := v_invalid + 1;
            v_results := v_results || jsonb_build_object(
                'row', v_row->'row', 'status', 'invalid', 'reason', 'missing phone and email');
            continue;
        end if;

        if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then
            v_invalid := v_invalid + 1;
            v_results := v_results || jsonb_build_object(
                'row', v_row->'row', 'status', 'invalid', 'reason', 'invalid phone');
            continue;
        end if;

        if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
            v_invalid := v_invalid + 1;
            v_results := v_results || jsonb_build_object(
                'row', v_row->'row', 'status', 'invalid', 'reason', 'invalid email');
            continue;
        end if;

        select co.id, co.company_id into v_contact_id, v_company_id
        from public.contacts co
        where (v_phone is not null and co.phone_e164 = v_phone)
           or (v_email is not null and co.email_jsonb @> jsonb_build_array(jsonb_build_object('email', v_email)))
        order by co.id
        limit 1;

        if v_contact_id is null then
            v_not_found := v_not_found + 1;
            v_results := v_results || jsonb_build_object(
                'row', v_row->'row', 'status', 'not_found', 'reason', 'no matching lead');
            continue;
        end if;

        if v_company_id is null then
            select c.id into v_company_id from public.companies c
            where lower(c.name) = lower(nullif(trim(v_row->>'company_name'), ''))
            order by c.id
            limit 1;
        end if;

        if v_company_id is null then
            v_not_found := v_not_found + 1;
            v_results := v_results || jsonb_build_object(
                'row', v_row->'row', 'status', 'not_found', 'reason', 'lead has no company',
                'contact_id', v_contact_id);
            continue;
        end if;

        update public.companies c set
            swot_analysis = case
                when nullif(trim(v_row->>'swot_analysis'), '') is not null
                then nullif(trim(v_row->>'swot_analysis'), '')
                else c.swot_analysis end,
            business_description = case
                when nullif(trim(v_row->>'business_description'), '') is not null
                then nullif(trim(v_row->>'business_description'), '')
                else c.business_description end,
            pitch_point = case
                when nullif(trim(v_row->>'pitch'), '') is not null
                then nullif(trim(v_row->>'pitch'), '')
                else c.pitch_point end,
            decision_makers = case
                when nullif(trim(v_row->>'decision_makers'), '') is not null
                then nullif(trim(v_row->>'decision_makers'), '')
                else c.decision_makers end,
            city = case
                when nullif(trim(v_row->>'city'), '') is not null
                then nullif(trim(v_row->>'city'), '')
                else c.city end,
            address = case
                when nullif(trim(v_row->>'address'), '') is not null
                then nullif(trim(v_row->>'address'), '')
                else c.address end,
            priority = case
                when nullif(trim(v_row->>'priority'), '') is not null
                then nullif(trim(v_row->>'priority'), '')
                else c.priority end
        where c.id = v_company_id
          and (
              nullif(trim(v_row->>'swot_analysis'), '') is not null
              or nullif(trim(v_row->>'business_description'), '') is not null
              or nullif(trim(v_row->>'pitch'), '') is not null
              or nullif(trim(v_row->>'decision_makers'), '') is not null
              or nullif(trim(v_row->>'city'), '') is not null
              or nullif(trim(v_row->>'address'), '') is not null
              or nullif(trim(v_row->>'priority'), '') is not null
          );

        if found then
            v_updated := v_updated + 1;
            v_results := v_results || jsonb_build_object(
                'row', v_row->'row', 'status', 'updated',
                'contact_id', v_contact_id, 'company_id', v_company_id);
        else
            v_unchanged := v_unchanged + 1;
            v_results := v_results || jsonb_build_object(
                'row', v_row->'row', 'status', 'unchanged', 'reason', 'no fields to update',
                'contact_id', v_contact_id, 'company_id', v_company_id);
        end if;
    end loop;

    return jsonb_build_object(
        'updated', v_updated,
        'not_found', v_not_found,
        'invalid', v_invalid,
        'unchanged', v_unchanged,
        'rows', v_results
    );
end;
$$;

revoke all on function public.update_leads_from_import(jsonb) from public, anon;
grant all on function public.update_leads_from_import(jsonb) to authenticated;
grant all on function public.update_leads_from_import(jsonb) to service_role;
