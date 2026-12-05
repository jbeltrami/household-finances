-- --- cap financings.installments_total at 600 ------------------
-- The amortization schedule is built by looping once per parcela, on
-- every financing page and inside the daily Aviso and monthly report
-- crons. One typo (3 600 000 instead of 360) made that user's pages
-- never load and stalled both crons for every space after theirs.
--
-- The form parser refuses more than 600 with a message; this makes
-- the database refuse it too, so no other path can store one.
-- 600 = 50 years, longer than any real Brazilian housing loan.
--
-- Contas parceladas (entries) are deliberately not capped: their
-- installment arithmetic does not loop.
--
-- Fails if a row over 600 already exists; fix that row first.
alter table public.financings
  add constraint financings_installments_total_max
  check (installments_total <= 600);
