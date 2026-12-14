-- Manual SWOT analysis on the company (lead). Used when AxiCore AI generation
-- is unavailable; filled in by the team in the CRM.

alter table public.companies
  add column if not exists swot_analysis text;

create or replace view public.companies_summary with (security_invoker = on) as
select
    c.id,
    c.created_at,
    c.name,
    c.sector,
    c.size,
    c.linkedin_url,
    c.website,
    c.phone_number,
    c.address,
    c.zipcode,
    c.city,
    c.state_abbr,
    c.sales_id,
    c.context_links,
    c.country,
    c.description,
    c.revenue,
    c.tax_identifier,
    c.logo,
    (select count(*) from public.deals d where d.company_id = c.id) as nb_deals,
    (select count(*) from public.contacts co where co.company_id = c.id) as nb_contacts,
    c.lead_date,
    c.email,
    c.whatsapp_number,
    c.pitch_point,
    c.business_description,
    c.priority,
    c.decision_makers,
    c.category,
    c.swot_analysis
from public.companies c;
