# 05: Ownership and direction are enforced by foreign keys

**What to build:** A Despesa, Conta, Financiamento or Receita can be saved
pointing at another space's Categoria or Pagador, or at a Categoria of the
wrong direction (an outflow Categoria on a Receita). Loan child rows
(amortizações extraordinárias, parcela marks) rely on a guard that each action
has to remember. ADR 0003 makes the database the security boundary, so make the
database refuse all of these, and make the actions turn its refusal into plain
Portuguese.

Migration 0018:
- `categories`, `payers` and `financings` each gain `unique (space_id, id)`.
  `categories` also gains `unique (space_id, id, kind)`.
- `entries`, `recurring_bill_templates` and `financings` gain a `category_kind`
  column fixed to `'outflow'`, and `income_entries` one fixed to `'income'`,
  each with a default and a check pinning it to that one value. The app never
  writes the column.
- The `category_id` foreign keys become
  `(space_id, category_id, category_kind) → categories(space_id, id, kind)` with
  `on delete set null (category_id)`.
- `income_entries.payer_id` becomes `(space_id, payer_id) → payers(space_id, id)`
  with `on delete set null (payer_id)`.
- `financing_extra_payments` and `financing_installment_payments` gain
  `(space_id, financing_id) → financings(space_id, id)` and keep their cascade
  on delete.
- No data repair. If an existing row breaks a constraint, the migration fails.

Application side: one shared module holds the Postgres error codes the app
reacts to, unique violation (`23505`, defined three times today) and
foreign-key violation (`23503`). Actions that take a Categoria or Pagador map a
foreign-key violation to "Categoria inválida" or "Pagador inválido", and the
loan child-row actions map it to "Financiamento não encontrado". Delete the
loan-ownership guard and its three call sites, and the now-unused
category-by-id lookup in the taxonomy module.

ADR 0005 records the choice of a fixed column plus a composite key, over a
trigger or per-action guards, and says it extends ADR 0003.

See decisions 4 and 5 and stories 18–29, 38 and 39 in
`docs/specs/ponytail-initial-findings.md`.

**Blocked by:** 03 (0018 follows 0017, and this ticket extends 03's local SQL
script).

**Status:** ready-for-agent

- [ ] Migration 0018 adds the keys, columns and checks above. The README's
      "current head" names 0018.
- [ ] A read-only check query, to run in the SQL Editor before migrating, lists
      every existing row that would break a new constraint.
- [ ] The local SQL script expects refusals for a cross-space Categoria
      reference, a wrong-direction Categoria, a cross-space Pagador and a
      cross-space loan child row.
- [ ] The script deletes a Categoria in use and a Pagador in use, and expects
      only `category_id` / `payer_id` cleared on the referencing rows.
- [ ] The Postgres error codes are defined once. The three `23505` copies are
      gone.
- [ ] A refused Categoria or Pagador shows "Categoria inválida" / "Pagador
      inválido". A refused loan child row shows "Financiamento não encontrado".
- [ ] The loan-ownership guard, its call sites and the unused category-by-id
      lookup are deleted.
- [ ] `docs/adr/0005-…` exists and explains why every table carries a fixed
      `category_kind` column.
- [ ] Before production: the project runs Postgres 15 or later, since
      `on delete set null (column)` needs it. This is noted in the report back
      to the maintainer, not done by the agent.
- [ ] The whole suite, `typecheck` and `lint` pass.
