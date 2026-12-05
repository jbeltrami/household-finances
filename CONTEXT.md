# Home Finances

A personal monthly finance planner. Each user tracks what comes in, what goes
out, and what's left — one month at a time. This file defines the shared
vocabulary; it is a glossary and nothing else. Implementation lives in
the code, the ADRs under `docs/adr/`, and `README.md`.

The user interface is Portuguese; the code is English. Several concepts
therefore carry two names, and the pairing is not always obvious. Both are
listed below.

## Language

**Receitas** (code: _income_):
Money flowing into the space. Each entry is expected on a date and is either
received or still pending.
_Avoid_: Ganhos, entradas, revenue, earnings

**Contas** (code: _bills_):
Recurring obligations — money that must go out on a schedule, whether the user
likes it or not. Every Conta traces back to a template that defines its
recurrence.
_Avoid_: Boletos, faturas, obligations, recurring expenses

The word has a strict sense and a colloquial one, and both are correct in their
place. **In code, Conta is strict**: a row whose template defines a recurrence,
which a parcela de Financiamento is not. **In the interface it is loose**, the
way a Brazilian talking about paying the month's contas means everything falling
due, the parcela included. So user-facing copy may count a parcela as a "conta"
— "2 contas vencem" over a day holding one Conta and one parcela — where a type,
a fold or this glossary never would. Where the interface needs the precise
class, the word is Obrigação; where it does not, "conta" is what people say.

**Despesas** (code: _expenses_, or _one-off entries_):
Discretionary spending — money that went out without a recurring obligation
behind it. A Despesa records money already gone, so it carries no paid state.
_Avoid_: Gastos, compras, despesas avulsas, purchases

**Financiamento** (code: _financing_):
A loan amortised over a fixed term. Each month it owes one **parcela**; paying
ahead is an **amortização extraordinária**, which either shortens the term or
lowers the parcela. A Financiamento is not a Conta in the strict sense above —
it has no recurrence rule to edit, only the schedule its own maths produces.
_Avoid_: Empréstimo, dívida, mortgage, loan

**Saldo devedor** (code: _outstanding balance_):
The principal of a Financiamento not yet paid back: what was borrowed, less the
amortização inside every parcela paid and every amortização extraordinária
already made. It holds no interest still to come, so it is less than the sum of
the parcelas left. Despite the word it is unrelated to **Saldo**, and it is
never shortened to it.
_Avoid_: Dívida, total devido, debt, balance

**Total a pagar**:
Every parcela of a Financiamento not yet paid, Vencidas included, plus every
amortização extraordinária recorded for a future date: the Saldo devedor plus
the interest still to come. It is what the loan will still cost if the plan as
recorded runs to term.
_Avoid_: Custo restante, total devido, remaining cost

**Parcelas deste mês** (code: _installments this month_):
Every parcela falling due in the current calendar month, across all
Financiamentos, paid or not — the month's cash, as the monthly view lists it.
A Vencida parcela from an earlier month is not part of it; the Vencida signal
already chases that one.
_Avoid_: Parcelas do mês, monthly payment

**Quitação** (code: _payoff_):
The month in which the last parcela of the last Financiamento falls due — the
point at which the household owes nothing. Once every parcela is marked paid
there is no such month, and the interface says "Quitado" instead. It keys off
the paid marks, not off a Saldo devedor reaching zero.
_Avoid_: Fim, término, data final, payoff date, end date

**Economia com amortizações** (code: _savings_):
The interest that amortizações extraordinárias have removed, measured against
the same Financiamentos with none recorded, plus how many parcelas they
removed. Counted in parcelas rather than months, since with several
Financiamentos a shortened one that does not end last leaves the Quitação
where it was. A future-dated amortização counts, so a recorded plan shows what
it would save.
_Avoid_: Desconto, juros economizados, interest saved

Contas, Despesas and Financiamentos are all outflows, and they divide on
**obligation vs. discretionary** rather than scheduled vs. unscheduled: a Conta
and a parcela must be paid, a Despesa and an amortização extraordinária are
chosen.

**Obrigação** (code: _obligation_):
An outflow the user is committed to — a Conta or a parcela de Financiamento.
Despesas and amortizações extraordinárias are not Obrigações: money already
gone, or money chosen freely. Obrigação names the class that can be Vencida,
and it is the only class the app ever chases the user about.
_Avoid_: Compromisso, dívida, commitment, liability

**Vencida** (code: _overdue_):
An Obrigação whose date has passed while it is still unpaid. A Despesa can
never be Vencida — it records money that already went, so it has no due date to
miss. Being Vencida is the app's single urgency signal: it reddens the day's dot
in the calendar, it is what _Saldo até o momento_ treats as already gone, and it
is what an Aviso reports. Days turn over at midnight in São Paulo, for every
user: "today", and so whether something is Vencida, is the São Paulo date.
_Avoid_: Atrasada, em atraso, late, past-due

**Aviso** (code: _alert_):
An email telling the user which Obrigações are Vencidas. It names each one
rather than only counting them, and it repeats once a day for as long as any
remain unpaid. On by default, and switching Avisos off leaves the monthly
report untouched.
_Avoid_: Notificação, lembrete, reminder, nudge

**Categoria** (code: _category_):
A user-defined bucket that groups money by kind. Each space manages its own
list. A Categoria is direction-scoped: it belongs either to Receitas or to the
outflows — Contas, Despesas and Financiamentos alike — never to both. Categorising a flow is
optional, and money left uncategorised is reported as its own bucket rather
than hidden.
_Avoid_: Fonte, tipo, grupo, tag, rubrica

**Pagador** (code: _payer_):
The named institution behind a Receita — an employer, a client, the
government. A Pagador answers _who paid_; a Categoria answers _what kind of
money it was_. The two are independent: one Pagador can send both a Salário and
a Restituição. Outflows have no Pagador; the counterparty of a Conta is carried
by the Conta's own name.
_Avoid_: Fonte, origem, source, cliente

**Fonte** is deliberately absent from this vocabulary. In pt-BR _fonte de
renda_ reads as the kind of income ("minha fonte de renda é freelance"), which
is Categoria, while the word is equally reachable for the institution, which is
Pagador. It cannot name one without being misread as the other, so it names
neither.

**Saldo**:
What's left after everything. Scoped to all three flows: Receitas minus Contas
minus Despesas. Appears in two forms — _Saldo esperado_ (the whole month as
planned) and _Saldo até o momento_ (only what has actually moved, treating
Obrigações Vencidas as already gone). A bare "Saldo" always means this, never
a Saldo devedor.
_Avoid_: Balanço, net, total

**Resumo**:
The running-total strip beneath the monthly view — the component figures of
Saldo, broken out by flow and by settled-vs-pending. A Resumo is not a Saldo
and does not sum to one: _Saldo até o momento_ subtracts Obrigações Vencidas,
which are only a subset of _Falta pagar_.
_Avoid_: Summary, overview, balance

**Período** (code: _range_):
A stretch of consecutive days the user has picked out within one month. A
Período never spans two months, and a single day is a Período whose ends
coincide. The month a Período sits in is a *mês*, and is never itself called a
Período however many days it covers.
_Avoid_: Intervalo, faixa, janela, period, window, timespan

## Colour

Colour on aggregate figures encodes **direction of flow**, never good or bad
news: money coming in is green, money going out is red. `Pago até o momento` is
red because it is money that left, not green because paying bills is progress.

Red at the level of an individual row means something different — **Vencida**,
the app's one urgency signal (the CalendarStrip dot). Row amounts
stay neutral so that signal keeps its meaning.

A Saldo devedor or a Total a pagar is a stock, not a flow, so it stays neutral
too. In a chart, a series colour only says which Financiamento it is, never
direction or urgency.
