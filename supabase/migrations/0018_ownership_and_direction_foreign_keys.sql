-- --- ownership and direction are foreign keys ------------------
-- See docs/adr/0005. RLS checks that a written row's own space_id is
-- the caller's, not that the rows it points at are. Before this, a
-- Despesa could reference another space's Categoria, a Receita an
-- outflow Categoria, and a parcela mark another space's Financiamento.
-- Composite keys that carry space_id (and, for Categorias, kind) make
-- Postgres refuse all of these, whatever path writes the row.
--
-- `category_kind` is a fixed column so that the direction can be part
-- of the key: each table can only ever point at Categorias of its own
-- kind. The app never writes it.
--
-- `on delete set null (category_id)` clears only the reference, never
-- space_id or category_kind. It needs Postgres 15+.
--
-- No data repair: a row that already breaks a rule makes this fail.
-- Run supabase/checks/0018_preflight.sql in the SQL Editor first.

alter table public.categories
  add constraint categories_space_id_key unique (space_id, id),
  add constraint categories_space_id_kind_key unique (space_id, id, kind);

alter table public.payers
  add constraint payers_space_id_key unique (space_id, id);

alter table public.financings
  add constraint financings_space_id_key unique (space_id, id);

-- Categoria, per table: fixed kind column, then the composite key.
alter table public.entries
  add column category_kind text not null default 'outflow'
    check (category_kind = 'outflow'),
  drop constraint entries_category_id_fkey,
  add constraint entries_category_id_fkey
    foreign key (space_id, category_id, category_kind)
    references public.categories (space_id, id, kind)
    on delete set null (category_id);

alter table public.recurring_bill_templates
  add column category_kind text not null default 'outflow'
    check (category_kind = 'outflow'),
  drop constraint recurring_bill_templates_category_id_fkey,
  add constraint recurring_bill_templates_category_id_fkey
    foreign key (space_id, category_id, category_kind)
    references public.categories (space_id, id, kind)
    on delete set null (category_id);

alter table public.financings
  add column category_kind text not null default 'outflow'
    check (category_kind = 'outflow'),
  drop constraint financings_category_id_fkey,
  add constraint financings_category_id_fkey
    foreign key (space_id, category_id, category_kind)
    references public.categories (space_id, id, kind)
    on delete set null (category_id);

alter table public.income_entries
  add column category_kind text not null default 'income'
    check (category_kind = 'income'),
  drop constraint income_entries_category_id_fkey,
  add constraint income_entries_category_id_fkey
    foreign key (space_id, category_id, category_kind)
    references public.categories (space_id, id, kind)
    on delete set null (category_id),
  drop constraint income_entries_payer_id_fkey,
  add constraint income_entries_payer_id_fkey
    foreign key (space_id, payer_id)
    references public.payers (space_id, id)
    on delete set null (payer_id);

-- Financiamento child rows: the Financiamento must be in the row's own space.
alter table public.financing_extra_payments
  drop constraint financing_extra_payments_financing_id_fkey,
  add constraint financing_extra_payments_financing_id_fkey
    foreign key (space_id, financing_id)
    references public.financings (space_id, id)
    on delete cascade;

alter table public.financing_installment_payments
  drop constraint financing_installment_payments_financing_id_fkey,
  add constraint financing_installment_payments_financing_id_fkey
    foreign key (space_id, financing_id)
    references public.financings (space_id, id)
    on delete cascade;
