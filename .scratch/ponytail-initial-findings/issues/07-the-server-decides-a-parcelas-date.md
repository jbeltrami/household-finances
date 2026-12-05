# 07: The server decides a parcela's date

**What to build:** Marking a parcela paid trusts a date sent by the browser,
both for the month-lock check and for the recorded payment date. Make the
server work out the parcela's real date from the loan's own schedule.

Both installment actions, the month-view toggle and the detail-page back-fill,
drop their date argument. They load the space's hydrated financing ledger, find
the Financiamento, and find the parcela by number in its schedule. The toggle
uses that row's date for the month-lock check and still records today's São
Paulo date as the payment date. The back-fill records that row's date as the
payment date. A Financiamento not in the ledger (another space's, or inactive)
gives "Financiamento não encontrado". A parcela number not in its schedule gives
"Parcela não encontrada". The ledger is capped at 600 rows per loan, so a click
costs one bounded schedule rebuild.

The month-lock check on amortizações extraordinárias is out of scope. It
already validates its own date.

See decision 7 and stories 34–35 in `docs/specs/ponytail-initial-findings.md`.

**Blocked by:** 01 (the toggle records the São Paulo date), 05 (the same actions
lose the ownership guard and gain the error mapping there).

**Status:** ready-for-agent

- [ ] Neither installment action accepts a date from the client, and no caller
      sends one.
- [ ] The toggle's month-lock check uses the parcela's scheduled date.
- [ ] The toggle records today's São Paulo date as the payment date.
- [ ] The back-fill records the parcela's scheduled date as the payment date.
- [ ] An unknown or inactive Financiamento gives "Financiamento não
      encontrado". An unknown parcela number gives "Parcela não encontrada".
- [ ] The tests check the dates through the schedule rows the actions read. No
      helper is added just for testing.
- [ ] The whole suite, `typecheck` and `lint` pass.
