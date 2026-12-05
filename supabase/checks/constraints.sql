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

rollback;
