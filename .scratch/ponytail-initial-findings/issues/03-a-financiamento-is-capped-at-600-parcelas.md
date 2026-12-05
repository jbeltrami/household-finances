# 03: A Financiamento is capped at 600 parcelas

**What to build:** A Financiamento can be created with any number of parcelas.
One typo (3 600 000 instead of 360) makes that user's loan pages never load,
and it stalls the daily Aviso and the monthly report for every user processed
after them. Refuse a parcela count above 600, in the form with a clear
Portuguese message and in the database with a check constraint (migration
0017), so that no other path can store one.

Contas parceladas are not capped: their installment arithmetic does not loop.

See decision 2 and stories 12–14 in `docs/specs/ponytail-initial-findings.md`.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The financing form parser accepts 600 and refuses 601 with a Portuguese
      message. It is tested with plain `FormData` and no fakes.
- [ ] Migration 0017 adds a check constraint with the same bound on
      `financings.installments_total`.
- [ ] The README's "current head" names 0017.
- [ ] A SQL script, run against a local Supabase in Docker (`supabase start`,
      stopped afterwards; the hosted project is never touched), inserts a
      601-parcela Financiamento and is refused. Ticket 05 extends this script.
- [ ] The whole suite, `typecheck` and `lint` pass.
