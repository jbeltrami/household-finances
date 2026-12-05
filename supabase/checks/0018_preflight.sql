-- Read-only. Run in the SQL Editor BEFORE applying migration 0018.
-- Lists every existing row that would make 0018 fail. Empty result =
-- safe to migrate. Fix (or decide about) each listed row by hand: 0018
-- deliberately repairs nothing.
select 'entries' as tbl, r.id, 'category' as problem
  from public.entries r join public.categories c on c.id = r.category_id
 where c.space_id <> r.space_id or c.kind <> 'outflow'
union all
select 'recurring_bill_templates', r.id, 'category'
  from public.recurring_bill_templates r join public.categories c on c.id = r.category_id
 where c.space_id <> r.space_id or c.kind <> 'outflow'
union all
select 'financings', r.id, 'category'
  from public.financings r join public.categories c on c.id = r.category_id
 where c.space_id <> r.space_id or c.kind <> 'outflow'
union all
select 'income_entries', r.id, 'category'
  from public.income_entries r join public.categories c on c.id = r.category_id
 where c.space_id <> r.space_id or c.kind <> 'income'
union all
select 'income_entries', r.id, 'payer'
  from public.income_entries r join public.payers p on p.id = r.payer_id
 where p.space_id <> r.space_id
union all
select 'financing_extra_payments', r.id, 'financing'
  from public.financing_extra_payments r join public.financings f on f.id = r.financing_id
 where f.space_id <> r.space_id
union all
select 'financing_installment_payments', r.id, 'financing'
  from public.financing_installment_payments r join public.financings f on f.id = r.financing_id
 where f.space_id <> r.space_id
order by 1, 3, 2;
