-- Database guards that must refuse bad rows, checked against a LOCAL
-- Supabase only (never the hosted project):
--
--   supabase start && npm run db:check && supabase stop
--
-- `db:check` (package.json) replays every migration first, so a
-- migration that cannot run on a fresh database fails here too.
--
-- Everything runs in one transaction that is rolled back. Each check
-- raises (and psql exits non-zero) if the bad row is accepted.
begin;

-- The on_auth_user_created trigger (0001/0010) creates this user's space.
insert into auth.users (id, email)
values ('00000000-0000-0000-0000-0000000000c1', 'checks@example.test');

-- 0017: a Financiamento cannot have more than 600 parcelas.
do $$
declare
  sid uuid := (select id from public.spaces
               where created_by = '00000000-0000-0000-0000-0000000000c1');
begin
  insert into public.financings
    (space_id, name, principal, interest_rate, rate_period,
     amortization_system, start_date, installments_total)
  values (sid, 'ok', 1000, 1, 'monthly', 'price', '2026-01-10', 600);

  begin
    insert into public.financings
      (space_id, name, principal, interest_rate, rate_period,
       amortization_system, start_date, installments_total)
    values (sid, 'typo', 1000, 1, 'monthly', 'price', '2026-01-10', 601);
    raise exception 'FAIL: a 601-parcela financing was accepted';
  exception when check_violation then
    raise notice 'ok: 601 parcelas refused';
  end;
end $$;

-- 0018: ownership and direction are foreign keys.
insert into auth.users (id, email)
values ('00000000-0000-0000-0000-0000000000c2', 'other@example.test');

-- Runs `stmt` and raises unless Postgres refuses it with a foreign-key
-- violation on constraint `fk`. The app reads some constraint names (see
-- src/lib/supabase/errors.ts), so a rename must fail here.
create function pg_temp.expect_fk_refusal(label text, fk text, stmt text)
returns void language plpgsql as $$
declare
  refused_by text;
begin
  begin
    execute stmt;
  exception when foreign_key_violation then
    get stacked diagnostics refused_by = constraint_name;
    if refused_by <> fk then
      raise exception 'FAIL: % refused by %, expected %', label, refused_by, fk;
    end if;
    raise notice 'ok: % refused', label;
    return;
  end;
  raise exception 'FAIL: % was accepted', label;
end $$;

do $$
declare
  mine   uuid := (select id from public.spaces
                  where created_by = '00000000-0000-0000-0000-0000000000c1');
  theirs uuid := (select id from public.spaces
                  where created_by = '00000000-0000-0000-0000-0000000000c2');
  my_out uuid; my_in uuid; their_out uuid; their_in uuid;
  my_payer uuid; their_payer uuid;
  my_fin uuid; their_fin uuid;
  e_id uuid; t_id uuid; i_id uuid;
begin
  insert into public.categories (space_id, kind, name) values (mine, 'outflow', 'chk out') returning id into my_out;
  insert into public.categories (space_id, kind, name) values (mine, 'income', 'chk in') returning id into my_in;
  insert into public.categories (space_id, kind, name) values (theirs, 'outflow', 'chk out') returning id into their_out;
  insert into public.categories (space_id, kind, name) values (theirs, 'income', 'chk in') returning id into their_in;
  insert into public.payers (space_id, name) values (mine, 'chk payer') returning id into my_payer;
  insert into public.payers (space_id, name) values (theirs, 'chk payer') returning id into their_payer;
  insert into public.financings
    (space_id, name, principal, interest_rate, rate_period,
     amortization_system, start_date, installments_total)
  values (mine, 'mine', 1000, 1, 'monthly', 'price', '2026-01-10', 12)
  returning id into my_fin;
  insert into public.financings
    (space_id, name, principal, interest_rate, rate_period,
     amortization_system, start_date, installments_total)
  values (theirs, 'theirs', 1000, 1, 'monthly', 'price', '2026-01-10', 12)
  returning id into their_fin;

  -- Cross-space Categoria, on every table that takes one.
  perform pg_temp.expect_fk_refusal('a cross-space Categoria on a Despesa',
    'entries_category_id_fkey', format(
    'insert into public.entries (space_id, date, name, amount, category_id) values (%L, ''2026-01-10'', ''x'', 1, %L)',
    mine, their_out));
  perform pg_temp.expect_fk_refusal('a cross-space Categoria on a Conta',
    'recurring_bill_templates_category_id_fkey', format(
    'insert into public.recurring_bill_templates (space_id, name, default_amount, category_id) values (%L, ''x'', 1, %L)',
    mine, their_out));
  perform pg_temp.expect_fk_refusal('a cross-space Categoria on a Financiamento',
    'financings_category_id_fkey', format(
    'update public.financings set category_id = %L where id = %L', their_out, my_fin));
  perform pg_temp.expect_fk_refusal('a cross-space Categoria on a Receita',
    'income_entries_category_id_fkey', format(
    'insert into public.income_entries (space_id, expected_date, name, amount, category_id) values (%L, ''2026-01-10'', ''x'', 1, %L)',
    mine, their_in));

  -- Wrong-direction Categoria, both ways.
  perform pg_temp.expect_fk_refusal('an outflow Categoria on a Receita',
    'income_entries_category_id_fkey', format(
    'insert into public.income_entries (space_id, expected_date, name, amount, category_id) values (%L, ''2026-01-10'', ''x'', 1, %L)',
    mine, my_out));
  perform pg_temp.expect_fk_refusal('an income Categoria on a Despesa',
    'entries_category_id_fkey', format(
    'insert into public.entries (space_id, date, name, amount, category_id) values (%L, ''2026-01-10'', ''x'', 1, %L)',
    mine, my_in));

  -- Cross-space Pagador.
  perform pg_temp.expect_fk_refusal('a cross-space Pagador on a Receita',
    'income_entries_payer_id_fkey', format(
    'insert into public.income_entries (space_id, expected_date, name, amount, payer_id) values (%L, ''2026-01-10'', ''x'', 1, %L)',
    mine, their_payer));

  -- Cross-space Financiamento child rows.
  perform pg_temp.expect_fk_refusal('an amortização on another space''s Financiamento',
    'financing_extra_payments_financing_id_fkey', format(
    'insert into public.financing_extra_payments (space_id, financing_id, date, amount, effect) values (%L, %L, ''2026-02-10'', 1, ''reduce_term'')',
    mine, their_fin));
  perform pg_temp.expect_fk_refusal('a parcela mark on another space''s Financiamento',
    'financing_installment_payments_financing_id_fkey', format(
    'insert into public.financing_installment_payments (space_id, financing_id, installment_number) values (%L, %L, 1)',
    mine, their_fin));

  -- Deleting a Categoria or Pagador in use clears only the reference.
  insert into public.entries (space_id, date, name, amount, category_id)
  values (mine, '2026-01-10', 'kept', 7, my_out) returning id into e_id;
  insert into public.recurring_bill_templates (space_id, name, default_amount, category_id)
  values (mine, 'kept', 7, my_out) returning id into t_id;
  update public.financings set category_id = my_out where id = my_fin;
  insert into public.income_entries (space_id, expected_date, name, amount, category_id, payer_id)
  values (mine, '2026-01-10', 'kept', 7, my_in, my_payer) returning id into i_id;

  delete from public.categories where id in (my_out, my_in);
  delete from public.payers where id = my_payer;

  if not exists (select 1 from public.entries
                 where id = e_id and space_id = mine and category_id is null and amount = 7) then
    raise exception 'FAIL: deleting a Categoria did not leave the Despesa intact and uncategorised';
  end if;
  if not exists (select 1 from public.recurring_bill_templates
                 where id = t_id and space_id = mine and category_id is null and default_amount = 7) then
    raise exception 'FAIL: deleting a Categoria did not leave the Conta intact and uncategorised';
  end if;
  if not exists (select 1 from public.financings
                 where id = my_fin and space_id = mine and category_id is null) then
    raise exception 'FAIL: deleting a Categoria did not leave the Financiamento intact and uncategorised';
  end if;
  if not exists (select 1 from public.income_entries
                 where id = i_id and space_id = mine and category_id is null
                   and payer_id is null and amount = 7) then
    raise exception 'FAIL: deleting a Categoria and Pagador did not leave the Receita intact';
  end if;
  raise notice 'ok: deleting a Categoria or Pagador in use clears only the reference';
end $$;

-- ADR 0005: every table that references a Categoria carries a fixed
-- category_kind and a key on (space_id, category_id, category_kind).
do $$
declare
  t text;
begin
  for t in
    select c.table_name from information_schema.columns c
    where c.table_schema = 'public' and c.column_name = 'category_id'
  loop
    if not exists (
      select 1 from pg_constraint k
      where k.conrelid = format('public.%I', t)::regclass
        and k.contype = 'f'
        and k.confrelid = 'public.categories'::regclass
        and k.conkey = array[
          (select attnum from pg_attribute where attrelid = k.conrelid and attname = 'space_id'),
          (select attnum from pg_attribute where attrelid = k.conrelid and attname = 'category_id'),
          (select attnum from pg_attribute where attrelid = k.conrelid and attname = 'category_kind')
        ]::int2[]
    ) then
      raise exception 'FAIL: public.% references categories without (space_id, category_id, category_kind); see docs/adr/0005. Also add it to REFERENCING_TABLES in src/helpers/taxonomy.ts', t;
    end if;
  end loop;
  raise notice 'ok: every category_id carries space and direction';
end $$;

rollback;
