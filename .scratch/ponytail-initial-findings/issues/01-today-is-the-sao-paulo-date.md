# 01: "Today" is the São Paulo date, everywhere

**What to build:** From 21:00 to midnight in São Paulo the app thinks it is
already tomorrow. On the last evening of a month it locks the month the user is
still living in, a Despesa or Receita saved without a date lands on tomorrow, a
parcela marked paid gets tomorrow's date, and the test Aviso calls a Conta due
today Vencida. Make days turn over at midnight São Paulo time for every user,
on every page.

São Paulo is the household's only time zone, as one constant. There is no
per-space setting. The helpers that answer "today" and "this month", and the
month-lock check built on them, read the current instant through an `Intl`
formatter fixed to `America/Sao_Paulo` rather than the process's local clock.
Every other server-side reader that turns "now" into a calendar date goes
through those helpers: the biweekly anchor, the login redirect, the month list,
the insights and settings pages, the sidebar, the marketing pages, the
category-report year, the daily Aviso and the test Aviso. Instants that are not
calendar dates (send timestamps, `generated_at`, `sent_at`) stay as they are.
Client components that call the same helpers then agree with the server on
hydration.

See decision 1 and stories 1–11 in `docs/specs/ponytail-initial-findings.md`.
The glossary already records the rule under Vencida in `CONTEXT.md`.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] With the clock pinned at an instant that is 1 December in UTC but still
      30 November in São Paulo, "today" is the 30th, the current month is
      November, and November is not locked. The date test suite uses vitest's
      fake timers for this.
- [ ] A second pin just after São Paulo midnight flips all three.
- [ ] A Despesa or Receita saved without a date defaults to the São Paulo date.
- [ ] Marking a parcela paid records the São Paulo date.
- [ ] The daily Aviso and the test Aviso judge Vencida by the São Paulo date. A
      Conta due today is not Vencida at 22:00.
- [ ] Signing in late in the evening lands on the São Paulo current month.
- [ ] The month view's lock banner agrees with what the server accepts.
- [ ] A biweekly Conta created in the evening anchors on the São Paulo date.
- [ ] The overview's "this month" figures and the reports page's last finished
      month use the São Paulo month.
- [ ] No server-side code that turns "now" into a calendar date reads the
      process's local clock directly.
- [ ] The whole suite, `typecheck` and `lint` pass.
