--
-- Row Level Security
-- This file declares RLS policies for all tables.
--

-- Enable RLS on all tables
alter table public.companies enable row level security;
alter table public.contacts enable row level security;
alter table public.contact_notes enable row level security;
alter table public.deals enable row level security;
alter table public.deal_notes enable row level security;
alter table public.sales enable row level security;
alter table public.tags enable row level security;
alter table public.tasks enable row level security;
alter table public.configuration enable row level security;
alter table public.favicons_excluded_domains enable row level security;
alter table public.company_sectors enable row level security;
alter table public.import_batches enable row level security;
alter table public.call_assignments enable row level security;
alter table public.call_logs enable row level security;
alter table public.call_recordings enable row level security;
alter table public.meetings enable row level security;
-- No policies: service role only
alter table public.google_connections enable row level security;
-- No policies: service role only
alter table public.salestrail_sync_state enable row level security;
alter table public.brochures enable row level security;
alter table public.user_invitations enable row level security;
alter table public.sales_impersonations enable row level security;

-- Admin and (non-impersonating) super_admin see every row. A BDE / manager
-- only sees their own leads and what hangs off them. Writes require
-- crm_can_write() so super_admin stays read-only. Disabled users have
-- crm_role() = null → no rows.

-- Companies
create policy "Enable read access for authenticated users" on public.companies for select to authenticated using ((select public.crm_can_read_all()) or sales_id = (select public.current_sales_id()) or exists (select 1 from public.contacts c where c.company_id = companies.id and c.assigned_to = (select public.current_sales_id())));
create policy "Enable insert for authenticated users only" on public.companies for insert to authenticated with check (public.crm_can_write());
create policy "Enable update for authenticated users only" on public.companies for update to authenticated using (((select public.crm_role()) = 'admin' or sales_id = (select public.current_sales_id()) or exists (select 1 from public.contacts c where c.company_id = companies.id and c.assigned_to = (select public.current_sales_id()))) and public.crm_can_write()) with check (public.crm_can_write());
create policy "Company Delete Policy" on public.companies for delete to authenticated using (((select public.crm_role()) = 'admin' or sales_id = (select public.current_sales_id()) or exists (select 1 from public.contacts c where c.company_id = companies.id and c.assigned_to = (select public.current_sales_id()))) and public.crm_can_write());

-- Contacts (leads)
create policy "Enable read access for authenticated users" on public.contacts for select to authenticated using ((select public.crm_can_read_all()) or assigned_to = (select public.current_sales_id()) or (assigned_to is null and sales_id = (select public.current_sales_id())));
create policy "Enable insert for authenticated users only" on public.contacts for insert to authenticated with check (public.crm_can_write());
create policy "Enable update for authenticated users only" on public.contacts for update to authenticated using (((select public.crm_role()) = 'admin' or assigned_to = (select public.current_sales_id()) or (assigned_to is null and sales_id = (select public.current_sales_id()))) and public.crm_can_write()) with check (public.crm_can_write());
create policy "Contact Delete Policy" on public.contacts for delete to authenticated using (((select public.crm_role()) = 'admin' or assigned_to = (select public.current_sales_id()) or (assigned_to is null and sales_id = (select public.current_sales_id()))) and public.crm_can_write());

-- Contact Notes
create policy "Enable read access for authenticated users" on public.contact_notes for select to authenticated using ((select public.crm_can_read_all()) or exists (select 1 from public.contacts c where c.id = contact_notes.contact_id));
create policy "Enable insert for authenticated users only" on public.contact_notes for insert to authenticated with check (public.crm_can_write());
create policy "Contact Notes Update policy" on public.contact_notes for update to authenticated using (((select public.crm_role()) = 'admin' or exists (select 1 from public.contacts c where c.id = contact_notes.contact_id)) and public.crm_can_write());
create policy "Contact Notes Delete Policy" on public.contact_notes for delete to authenticated using (((select public.crm_role()) = 'admin' or exists (select 1 from public.contacts c where c.id = contact_notes.contact_id)) and public.crm_can_write());

-- Deals (Leads board)
create policy "Enable read access for authenticated users" on public.deals for select to authenticated using ((select public.crm_can_read_all()) or sales_id = (select public.current_sales_id()));
create policy "Enable insert for authenticated users only" on public.deals for insert to authenticated with check (public.crm_can_write());
create policy "Enable update for authenticated users only" on public.deals for update to authenticated using (((select public.crm_role()) = 'admin' or sales_id = (select public.current_sales_id())) and public.crm_can_write()) with check (public.crm_can_write());
create policy "Deals Delete Policy" on public.deals for delete to authenticated using (((select public.crm_role()) = 'admin' or sales_id = (select public.current_sales_id())) and public.crm_can_write());

-- Deal Notes
create policy "Enable read access for authenticated users" on public.deal_notes for select to authenticated using ((select public.crm_can_read_all()) or exists (select 1 from public.deals d where d.id = deal_notes.deal_id));
create policy "Enable insert for authenticated users only" on public.deal_notes for insert to authenticated with check (public.crm_can_write());
create policy "Deal Notes Update Policy" on public.deal_notes for update to authenticated using (((select public.crm_role()) = 'admin' or exists (select 1 from public.deals d where d.id = deal_notes.deal_id)) and public.crm_can_write());
create policy "Deal Notes Delete Policy" on public.deal_notes for delete to authenticated using (((select public.crm_role()) = 'admin' or exists (select 1 from public.deals d where d.id = deal_notes.deal_id)) and public.crm_can_write());

-- Sales (team directory)
create policy "Enable read access for authenticated users" on public.sales for select to authenticated using (public.crm_role() is not null or user_id = auth.uid());

-- Tags
create policy "Enable read access for authenticated users" on public.tags for select to authenticated using (public.crm_role() is not null);
create policy "Enable insert for authenticated users only" on public.tags for insert to authenticated with check (public.crm_can_write());
create policy "Enable update for authenticated users only" on public.tags for update to authenticated using (public.crm_can_write());
create policy "Enable delete for authenticated users only" on public.tags for delete to authenticated using (public.crm_can_write());

-- Tasks
create policy "Enable read access for authenticated users" on public.tasks for select to authenticated using ((select public.crm_can_read_all()) or sales_id = (select public.current_sales_id()) or exists (select 1 from public.contacts c where c.id = tasks.contact_id));
create policy "Enable insert for authenticated users only" on public.tasks for insert to authenticated with check (public.crm_can_write());
create policy "Task Update Policy" on public.tasks for update to authenticated using (((select public.crm_role()) = 'admin' or sales_id = (select public.current_sales_id()) or exists (select 1 from public.contacts c where c.id = tasks.contact_id)) and public.crm_can_write());
create policy "Task Delete Policy" on public.tasks for delete to authenticated using (((select public.crm_role()) = 'admin' or sales_id = (select public.current_sales_id()) or exists (select 1 from public.contacts c where c.id = tasks.contact_id)) and public.crm_can_write());

-- Import batches
create policy "Enable read for managers" on public.import_batches for select to authenticated using (public.crm_role() is not null);
create policy "Enable insert for managers" on public.import_batches for insert to authenticated with check (public.crm_can_write());
create policy "Enable update for managers" on public.import_batches for update to authenticated using (public.crm_can_write()) with check (public.crm_can_write());
create policy "Enable delete for managers" on public.import_batches for delete to authenticated using (public.crm_can_write());

-- Daily dial queue (shared)
create policy "Enable read for own or managers" on public.call_assignments
    for select to authenticated
    using ((select public.crm_can_read_all()) or sales_id = (select public.current_sales_id()));
create policy "Enable read for own or managers" on public.call_logs
    for select to authenticated
    using ((select public.crm_can_read_all()) or sales_id = (select public.current_sales_id()));

-- Call recordings: admins/super_admin, the BDE who made the call, and whoever can see the lead.
-- Written only by the salestrail_sync edge function (service role).
create policy "Enable read for own, lead owner or admins" on public.call_recordings
    for select to authenticated
    using (
        (select public.crm_can_read_all())
        or sales_id = (select public.current_sales_id())
        or exists (select 1 from public.deals d where d.id = call_recordings.deal_id)
    );

-- Admins/super_admin, the host, whoever booked it, and anyone who can see the lead
create policy "Enable read for host, booker, lead owner or admins" on public.meetings
    for select to authenticated
    using (
        (select public.crm_can_read_all())
        or host_sales_id = (select public.current_sales_id())
        or created_by = (select public.current_sales_id())
        or exists (select 1 from public.deals d where d.id = meetings.deal_id)
    );

-- Brochures
create policy "Enable read access for authenticated users" on public.brochures for select to authenticated using (public.crm_role() is not null);
create policy "Enable update for managers" on public.brochures for update to authenticated using (public.crm_can_write()) with check (public.crm_can_write());

-- Company Sectors
create policy "Enable read access for authenticated users" on public.company_sectors for select to authenticated using (public.crm_role() is not null);
create policy "Enable insert for authenticated users only" on public.company_sectors for insert to authenticated with check (public.crm_can_write());

-- Configuration (still admin-only for writes)
create policy "Enable read for authenticated" on public.configuration for select to authenticated using (true);
create policy "Enable insert for admins" on public.configuration for insert to authenticated with check (public.is_admin());
create policy "Enable update for admins" on public.configuration for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Favicons excluded domains
create policy "Enable access for authenticated users only" on public.favicons_excluded_domains to authenticated using (true) with check (true);

-- Impersonation rows: actor can read their own (writes go through SECURITY DEFINER RPCs)
create policy "Read own impersonation" on public.sales_impersonations
  for select to authenticated
  using (actor_user_id = auth.uid());
