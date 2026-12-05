# Ownership and direction are foreign keys

Extends [ADR 0003](0003-the-database-is-the-security-boundary.md): the database,
not the application, decides what a row may point at.

RLS checks that a written row's own `space_id` is the caller's. It does not
check the rows that row references. A plain `category_id → categories(id)` key
accepts any Categoria in any space, and either direction. Before migration 0018
a Despesa could point at another household's Categoria, a Receita at an outflow
Categoria, and an amortização extraordinária at another household's
Financiamento. The only defence was code each action had to remember: a
kind-filtered picker, and a `callerOwnsFinancing` lookup in three Financiamento actions.

Migration 0018 makes every such reference carry the owner, and for Categorias
the direction:

- `(space_id, category_id, category_kind) → categories(space_id, id, kind)`
- `(space_id, payer_id) → payers(space_id, id)`
- `(space_id, financing_id) → financings(space_id, id)`

The actions keep no guard. They read Postgres' refusal (`23503`) and turn it
into "Categoria inválida", "Pagador inválido" or "Financiamento não encontrado".

## Why every table carries a fixed `category_kind` column

A foreign key can only compare columns, not constants. To make "an outflow row
may only point at an outflow Categoria" part of the key, the referencing table
needs a column holding `'outflow'`. So `entries`, `recurring_bill_templates` and
`financings` have `category_kind text not null default 'outflow'
check (category_kind = 'outflow')`, and `income_entries` the same with
`'income'`. The app never writes it.

It looks redundant. It is not: drop it and the key can no longer include `kind`,
and a Receita can be filed under "Mercado" again. Do not "simplify" it away.

Deleting a Categoria or Pagador uses `on delete set null (category_id)` /
`(payer_id)`, which clears only the reference. A plain `set null` would also
null `space_id` and `category_kind`, which are `not null`, and the delete would
fail. Column-list `set null` needs Postgres 15 or later.

## Considered and rejected

**A trigger** that looks up the referenced row and compares space and kind.
Works, but it is code the planner cannot see, it must be kept in step with every
new referencing table by hand, and it is easy to disable or forget on a new
table. A key is declarative, indexed, and shows up in the schema.

**Per-action guards**, as before. Every new action that takes a Categoria,
Pagador or Financiamento id must remember the check, and nothing fails when one
forgets. This is exactly the drift ADR 0003 exists to rule out.

## Consequences

- A new table that references a Categoria needs its own fixed `category_kind`
  column and a composite key, not a bare `category_id` key.
  `supabase/checks/constraints.sql` fails until it has both.
- Migration 0018 repairs no data. A row that already breaks a rule makes it
  fail; `supabase/checks/0018_preflight.sql` lists such rows beforehand.
- `supabase/checks/constraints.sql` proves each refusal and each delete
  against a local Supabase.
