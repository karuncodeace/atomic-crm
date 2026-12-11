

-- Answered calls stamp the connected date on the contact and its lead
create or replace trigger set_last_connected_at
    after insert on public.call_logs
    for each row execute function public.set_last_connected_at();

-- "Last updated" date of a lead, shown on the Kanban cards and the leads table
create or replace trigger set_deal_updated_at
    before update on public.deals
    for each row execute function public.set_deal_updated_at();

-- Tasks only go to an active BDE or manager (anyone else: unassigned)
create or replace trigger enforce_task_assignee
    before insert or update of sales_id on public.tasks
    for each row execute function public.enforce_task_assignee();

-- Stamps when a lead became Not Interested (deleted 3 days later)
create or replace trigger set_deal_not_interested_at
    before insert or update of stage on public.deals
    for each row execute function public.set_deal_not_interested_at();
