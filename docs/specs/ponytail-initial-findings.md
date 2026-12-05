# Fix the initial audit findings

**Status:** ready-for-agent

Ticketed under `.scratch/ponytail-initial-findings/issues/`. Delivered one
ticket at a time, in their numbered order, each left uncommitted for review
before the next starts.

## Problem Statement

The app gets several things quietly wrong, and none of them shows up until it
costs someone:

- From 21:00 to midnight in São Paulo the app believes it is already
  tomorrow. On the last evening of a month, the user is told the month they are
  still living in is locked and cannot log that evening's Despesa. A parcela
  marked paid that evening is recorded with tomorrow's date. The test Aviso
  calls a Conta due today Vencida.
- A Financiamento can be created with any number of parcelas. One typo (3 600 000
  instead of 360) makes that user's loan pages never load. Worse, it stalls the
  daily Aviso and the monthly report for every user processed after them.
- If the monthly report cannot read who opted out, it emails everyone,
  including people who switched it off.
- A Despesa, Conta, Financiamento or Receita can be saved pointing at another
  user's Categoria or Pagador, or at a Categoria of the wrong direction (an
  outflow Categoria on a Receita). The database, which ADR 0003 names as the
  security boundary, does not refuse it.
- The limit of three hand-sent emails per hour can be beaten by sending many
  requests at once. That puts the shared mailbox, and with it everyone's Avisos,
  at risk.
- Marking a parcela paid trusts a date sent by the browser, both for the
  month-lock check and for the recorded payment date.
- The Price amortization maths, which sets the parcela the user sees every
  month, has no test that would fail if it broke.

## Solution

From the user's side: days turn over at midnight São Paulo time, everywhere in
the app. A Financiamento longer than 600 parcelas is refused with a clear
message. Nobody who opted out ever receives a report because of a database
hiccup. A Categoria or Pagador can only be attached within its own space and
direction, and the database itself enforces it. The manual-send limit holds
however fast the button is pressed, and a send that fails at the mail server
does not use up the user's allowance. Marking a parcela paid uses the parcela's
real date, worked out by the server.

## User Stories

1. As a user logging a Despesa at 22:30 on the last day of the month, I want the month still open, so that I can record what I spent today.
2. As a user, I want a Despesa saved without a date to default to today's São Paulo date, so that evening entries don't land on tomorrow.
3. As a user, I want a Receita saved without a date to default to today's São Paulo date, so that it shows in the right day of the calendar.
4. As a user marking a parcela paid in the evening, I want its payment date recorded as today in São Paulo, so that my history is accurate.
5. As a user sending myself a test Aviso at 22:00, I want a Conta due today not called Vencida, so that the Aviso matches the rule that today still counts as on time.
6. As a user, I want the daily Aviso to judge what is Vencida by the São Paulo date, so that the email agrees with the calendar.
7. As a user signing in late in the evening, I want to land on the current month as São Paulo sees it, so that I am not dropped into next month.
8. As a user, I want the month view's lock banner to agree with what the server will accept, so that I'm never shown an editable month that then refuses my edit.
9. As a user creating a biweekly Conta in the evening, I want its anchor computed from today's São Paulo date, so that its occurrences land on the weekday I chose.
10. As a user, I want the overview's "this month" figures to use the São Paulo month, so that Parcelas deste mês are right on the last evening of a month.
11. As a user, I want the reports page to offer the just-finished month only once it has actually finished in São Paulo, so that I don't generate a report for a month still in progress.
12. As a user creating a Financiamento, I want a parcela count above 600 refused with a clear message, so that a typo cannot break my loan pages.
13. As a user, I want the database itself to refuse a Financiamento over 600 parcelas, so that no other path can store one.
14. As any user, I want the daily Aviso and monthly report to reach me even if someone else mistyped their loan, so that one user's input never silences my email.
15. As a user who switched the monthly report off, I want the run to stop rather than mail me when it cannot read my choice, so that "off" means off.
16. As a user who switched Avisos off, I want the same guarantee to keep holding, so that both emails follow one rule.
17. As the maintainer, I want both scheduled jobs to get the list of spaces to email from one place, so that the opt-out rule cannot drift between them again.
18. As a user, I want a Despesa to refuse a Categoria from another space, so that my data only ever points at my own records.
19. As a user, I want a Conta to refuse a Categoria from another space, so that its whole history stays mine.
20. As a user, I want a Financiamento to refuse a Categoria from another space, so that loan reports only show my Categorias.
21. As a user, I want a Receita to refuse a Categoria or Pagador from another space, so that income reports only show my own names.
22. As a user, I want a Receita refused if given an outflow Categoria, and an outflow given an income Categoria, so that the direction rule in the glossary actually holds.
23. As a user deleting a Categoria, I want the Despesas, Contas, Financiamentos and Receitas filed under it to become uncategorised and nothing else, so that deleting a Categoria never loses money records.
24. As a user deleting a Pagador, I want the Receitas from it to keep everything except the Pagador, so that no income disappears.
25. As a user, I want a refused Categoria or Pagador to show a plain Portuguese message, so that I understand what went wrong rather than seeing a database error.
26. As a user, I want an amortização extraordinária or a parcela mark refused if the Financiamento is not mine, so that my loan rows only ever belong to my loans.
27. As the maintainer, I want that loan-ownership rule enforced by the database rather than by a guard each action must remember, so that the next action gets it for free.
28. As the maintainer, I want any existing row that breaks the new rules to make the migration fail loudly, so that no Categoria is quietly removed from someone's history.
29. As the maintainer, I want a check query to run in the SQL Editor before migrating, so that I find offending rows before the migration does.
30. As a user, I want at most three hand-sent emails per hour however quickly I press the button, so that the shared mailbox stays healthy.
31. As a user whose hand-sent email failed at the mail server, I want that attempt not counted against my three, so that an outage doesn't lock me out.
32. As a user who presses send twice in the same instant at the limit, I accept that both may be refused, so that the limit can never be exceeded.
33. As a user, I want the scheduled jobs never throttled by the manual-send limit, so that my daily Aviso and monthly report always go out.
34. As a user marking a parcela paid from the month view, I want the lock check to use that parcela's real due date, so that the rule can't be bypassed or misapplied.
35. As a user back-filling a past loan's history on its detail page, I want each parcela's payment date to be its scheduled date, worked out by the server, so that back-filled history is accurate.
36. As a user, I want the parcela amount shown for a Price loan to be correct, so that I can trust what the app tells me to pay.
37. As a user who enters an annual rate, I want it converted to the effective monthly rate the Brazilian way, so that my schedule matches my bank's.
38. As the maintainer, I want the database error codes the app reacts to defined once, so that every action reads them the same way.
39. As the maintainer, I want an ADR explaining why each table carries a fixed `category_kind` column, so that nobody "simplifies" it away.

## Implementation Decisions

**1. One household time zone.** The app treats São Paulo as the only time zone,
as a single constant. There is no per-space setting. The date helpers that answer
"today" and "this month" (and the month-lock check built on them) read the
current instant through an `Intl` formatter fixed to `America/Sao_Paulo`, not
through the process's local clock. Every other server-side reader of "now"
that turns it into a calendar date goes through those helpers: the biweekly
anchor, the login redirect, the month list, the insights and settings pages,
the sidebar, the marketing pages and the category-report year. Instants that
are not calendar dates (send timestamps, `generated_at`, `sent_at`) stay as
they are. Client components calling the same helpers then get the same answer
on server and browser, so hydration agrees. The glossary already records the
rule under Vencida: days turn over at midnight in São Paulo, for every user.

**2. Cap of 600 parcelas on a Financiamento.** The financing form parser refuses
an `installments_total` above 600 with a Portuguese message. Migration 0017 adds
a check constraint for the same bound. The README's "current head" moves
forward. Contas parceladas are not capped: their installment arithmetic does not
loop, so a large count costs nothing.

**3. One opted-in-spaces reader, fail closed.** A single helper next to the
cron authorizer returns the ids of the spaces to email for a given opt-out
column (`monthly_report_enabled` or `overdue_alert_enabled`). It throws on a
read error from either the spaces list or the opt-outs. Both scheduled routes
use it and turn a throw into a 500, as the Aviso route does today. Absence of a
settings row still means enabled.

**4. Ownership and direction are foreign keys (migration 0018, ADR 0005).**
- `categories`, `payers` and `financings` each gain `unique (space_id, id)`.
  `categories` gains `unique (space_id, id, kind)`.
- `entries`, `recurring_bill_templates` and `financings` gain a `category_kind`
  column fixed to `'outflow'`, and `income_entries` one fixed to `'income'`.
  Each has a default and a check pinning it to that single value. The app never
  writes the column.
- The single-column `category_id` foreign keys are replaced by
  `(space_id, category_id, category_kind) → categories(space_id, id, kind)`,
  with `on delete set null (category_id)`, so deleting a Categoria clears only
  the reference.
- `income_entries.payer_id` becomes `(space_id, payer_id) → payers(space_id, id)`
  with `on delete set null (payer_id)`.
- `financing_extra_payments` and `financing_installment_payments` gain
  `(space_id, financing_id) → financings(space_id, id)`, keeping their existing
  cascade on delete.
- The migration does not repair data. If any existing row breaks a new
  constraint, it fails. A read-only check query is delivered with the change,
  for the maintainer to run in the SQL Editor beforehand.
- ADR 0005 records the choice (fixed column + composite key, over a trigger or
  per-action guards) and states that it extends ADR 0003.

**5. Server actions read the database's refusal.** A small shared module holds
the Postgres error codes the app reacts to: unique violation (`23505`, today
defined three times) and foreign-key violation (`23503`). The Categoria- and
Pagador-taking actions turn a foreign-key violation into a Portuguese message
("Categoria inválida" / "Pagador inválido"). The loan child-row actions turn it
into "Financiamento não encontrado". The loan-ownership guard and its three call
sites are deleted, since the database now enforces what they checked. The
now-unused category-by-id lookup in the taxonomy module is deleted too.

**6. Manual sends take their slot first.** The manual-send check becomes
claim-then-count:
- It inserts the space's `email_sends` row for this send.
- It counts the space's sends in the last hour, using the existing window
  arithmetic.
- If over the limit, it deletes the claimed row and refuses, with the existing
  retry time.
- If allowed, the send proceeds. If the mail transport throws, the claimed row
  is deleted, so a failed send costs no allowance. `email_sends` keeps meaning
  "mail that went out".
- Once a slot has been claimed, the manual path no longer records the send a
  second time. The scheduled jobs are unchanged: they never claim, never count,
  and record after a successful send.
- Accepted trade-off: two sends landing in the same instant at the limit may
  both be refused. The limit is never exceeded.

**7. The server decides a parcela's date.** Both installment actions (month-view
toggle and detail-page back-fill) drop their date argument. They load the
space's hydrated financing ledger, find the Financiamento and the parcela by
number in its schedule, and use that row's date: for the month-lock check (the
toggle), and as the recorded payment date (back-fill). The toggle keeps
recording today's São Paulo date as the payment date. A Financiamento not in the
ledger (not the caller's, or inactive) or a parcela number not in its schedule
gives "Financiamento não encontrado" / "Parcela não encontrada". The ledger is
already capped at 600 rows per loan, so this costs one bounded schedule rebuild
per click.

## Testing Decisions

Good tests here assert behaviour visible from outside the module: a date
string, a refusal message, which rows were written or deleted, which spaces
come back. They do not assert how the result was reached. Each test should fail
if the bug it guards came back.

- **Date helpers:** the existing date test suite, using vitest's fake timers to
  pin the clock at an instant that is already 1 December in UTC but still
  30 November in São Paulo. "Today" is the 30th, the current month is November,
  and November is not locked. A second pin, just after São Paulo midnight,
  flips all three. Prior art: the occurrence tests' notes on the real clock.
- **Financing form parser:** 600 accepted, 601 refused with the message.
  Plain `FormData`, no fakes. It is pure and currently untested.
- **Opted-in spaces reader:** against the shared fake Supabase client: opted-out
  spaces excluded, no settings row means included, and a seeded read error
  throws. The fake gains the ability to return a seeded error per table.
- **Manual-send slot:** against the same fake: under the limit, the claim row
  stays and the send is allowed. At the limit, the claim row is deleted and the
  verdict refuses with the right retry time. The fake gains recorded deletes.
  The existing pure window tests stay as they are.
- **Price amortization:** a new suite on the pure schedule builder.
  100 000 at 1% a month over 12 parcelas gives a payment of 8 884.88 and a final
  balance of zero. An annual 12.6825% converts to about 1% monthly. Prior art:
  the financing summary and overview suites, which build schedules from the
  same engine.
- **Parcela date:** asserted through the schedule rows the actions read. No new
  helper exists just for the test.
- **Migrations 0017 and 0018:** applied on a local Supabase started in Docker
  (`supabase start`, stopped afterwards; the hosted project is never touched).
  A SQL script inserts a cross-space Categoria reference, a wrong-direction
  Categoria, a cross-space Pagador and a cross-space loan child row, and expects
  each to be refused. It inserts a 601-parcela Financiamento and expects that
  refused too. It deletes a Categoria in use and expects only `category_id`
  cleared. This is the only seam that can test a constraint.
- The whole existing suite, `typecheck` and `lint` stay green after each
  change.

## Out of Scope

- A per-space or per-user time zone setting.
- Repairing existing rows that break the new constraints. The check query
  reports them; fixing them is a decision for the maintainer.
- A Postgres function or lock that makes the manual-send limit exact under
  simultaneous requests.
- Un-exporting types that are only used in their own module. Most are return
  types of exported functions, and exporting them is correct.
- Capping parcelas on Contas parceladas.
- The month-lock check on amortizações extraordinárias, which already validates
  its own date.
- Any UI change beyond the new refusal messages.

## Further Notes

- Source: the ponytail audit of 2026-12-03, findings 1–7, plus two smaller
  items it left out. The decisions above were settled in a grilling session the
  same day.
- Before applying 0017 and 0018 to production, confirm the project runs
  Postgres 15 or later (`on delete set null (column)` needs it), and run the
  check query.
- Glossary: the time-zone rule is already under Vencida in `CONTEXT.md`. No
  other new terms.
