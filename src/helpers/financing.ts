import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildSchedule,
  type AmortizationInput,
  type AmortizationSystem,
  type ExtraPaymentEffect,
  type ExtraPaymentInput,
  type RatePeriod,
  type Schedule,
} from "./amortization";
import { addMonthsYm, getMonthRange, todayYmd, yearMonthKey } from "./date";

// Stored financing parameters (the durable inputs — see
// supabase/migrations/0011_financing.sql). Everything else (payment,
// balance, remaining installments) is computed from these.
export type FinancingRow = {
  id: string;
  space_id: string;
  // Financiamento is a parallel ledger — its installments are computed from
  // these parameters rather than written to `entries` — so it needs its own
  // Categoria to be visible to spend reporting at all. Wiring it into the
  // aggregation totals belongs to the report piece.
  category_id: string | null;
  name: string;
  principal: number;
  interest_rate: number; // percent, as entered
  rate_period: RatePeriod;
  amortization_system: AmortizationSystem;
  start_date: string; // "YYYY-MM-DD"
  installments_total: number;
  active: boolean;
  created_at: string;
};

export type ExtraPaymentRow = {
  id: string;
  financing_id: string;
  date: string; // "YYYY-MM-DD"
  amount: number;
  effect: ExtraPaymentEffect;
  notes: string | null;
};

// A financing's monthly installment, surfaced as a "bill" in the monthly view.
export type MortgageBillItem = {
  financingId: string;
  financingName: string;
  installmentNumber: number;
  installmentsTotal: number; // effective term length (post extra payments)
  date: string;
  amount: number;
  paid: boolean;
};

// An extra payment, surfaced as an "expense" in the monthly view.
export type MortgageExpenseItem = {
  id: string;
  financingId: string;
  financingName: string;
  date: string;
  amount: number;
  effect: ExtraPaymentEffect;
};

export type FinancingSummary = {
  total: number; // effective number of installments
  paidCount: number;
  remaining: number;
  outstandingBalance: number;
  monthlyPayment: number; // the next unpaid installment's payment (0 if settled)
};

const FINANCING_COLUMNS =
  "id, space_id, name, principal, interest_rate, rate_period, amortization_system, start_date, installments_total, active, created_at, category_id";

function mapFinancing(r: Record<string, unknown>): FinancingRow {
  return {
    id: r.id as string,
    space_id: r.space_id as string,
    category_id: (r.category_id as string | null) ?? null,
    name: r.name as string,
    principal: Number(r.principal),
    interest_rate: Number(r.interest_rate),
    rate_period: r.rate_period as RatePeriod,
    amortization_system: r.amortization_system as AmortizationSystem,
    start_date: r.start_date as string,
    installments_total: Number(r.installments_total),
    active: r.active as boolean,
    created_at: r.created_at as string,
  };
}

function mapExtraPayment(r: Record<string, unknown>): ExtraPaymentRow {
  return {
    id: r.id as string,
    financing_id: r.financing_id as string,
    date: r.date as string,
    amount: Number(r.amount),
    effect: r.effect as ExtraPaymentEffect,
    notes: (r.notes as string | null) ?? null,
  };
}

// Translate a stored financing into the engine's input shape.
export function toAmortizationInput(f: FinancingRow): AmortizationInput {
  return {
    principal: f.principal,
    ratePercent: f.interest_rate,
    ratePeriod: f.rate_period,
    system: f.amortization_system,
    startDate: f.start_date,
    installments: f.installments_total,
  };
}

function toExtraInputs(extras: ExtraPaymentRow[]): ExtraPaymentInput[] {
  return extras.map((e) => ({
    date: e.date,
    amount: e.amount,
    effect: e.effect,
  }));
}

// Build the computed schedule for a stored financing + its extra payments.
export function buildFinancingSchedule(
  f: FinancingRow,
  extras: ExtraPaymentRow[]
): Schedule {
  return buildSchedule(toAmortizationInput(f), toExtraInputs(extras));
}

// Progress + outstanding balance.
//
// Outstanding balance is what's still owed *today*: the original principal
// minus the ordinary principal amortized by paid installments, minus every
// extra payment already made (dated on/before today). Anchoring it to the
// principal actually paid — rather than to the balance at the last paid
// installment — means a recorded amortização extraordinária reduces the
// balance immediately, even before any installment is marked paid.
export function summarizeFinancing(
  schedule: Schedule,
  paidNumbers: Set<number>,
  extras: ExtraPaymentRow[] = []
): FinancingSummary {
  const total = schedule.rows.length;
  const today = todayYmd();

  let paidCount = 0;
  let amortizedByPaid = 0; // ordinary principal from paid installments
  for (const row of schedule.rows) {
    if (paidNumbers.has(row.number)) {
      paidCount += 1;
      amortizedByPaid += row.amortization;
    }
  }

  let extrasPaid = 0; // extraordinary principal already paid
  for (const e of extras) {
    if (e.date <= today) extrasPaid += e.amount;
  }

  const outstandingBalance = Math.max(
    0,
    Math.round(
      (schedule.totals.principal - amortizedByPaid - extrasPaid) * 100
    ) / 100
  );

  // Next unpaid installment drives the "current monthly payment" figure.
  const nextUnpaid = schedule.rows.find((r) => !paidNumbers.has(r.number));
  const monthlyPayment = nextUnpaid ? nextUnpaid.payment : 0;

  return {
    total,
    paidCount,
    remaining: total - paidCount,
    outstandingBalance,
    monthlyPayment,
  };
}

// Per-financing standing for a monthly report, computed AS OF the report
// month-end (a historical snapshot, consistent with the rest of the report).
export type FinancingReportRow = {
  name: string;
  system: AmortizationSystem;
  ratePercent: number;
  ratePeriod: RatePeriod;
  installmentNumber: number | null; // parcela do mês (null if none this month)
  installmentAmount: number | null;
  installmentPaid: boolean;
  paidCount: number; // installments paid as of month-end
  totalInstallments: number; // effective term (schedule length)
  percentComplete: number; // 0–100
  outstandingBalance: number; // as of month-end
  payoffDate: string; // projected last installment date ("YYYY-MM-DD")
};

export type ReportFoldRow = {
  date: string;
  name: string;
  amount: number;
  paid: boolean;
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

// --- The hydration seam --------------------------------------
// Every consumer of a Financiamento needs the same four things: the loan,
// its amortizações extraordinárias, which parcelas are marked paid, and the
// schedule computed from all three. Working those out was written five
// different ways — twice with batched queries, three times one loan at a
// time — so a new field meant finding five fetches.
//
// This is the one place that answers it. Everything above it is a pure
// projection: give it a hydrated ledger and it returns rows, with no
// database in reach.

export type HydratedFinancing = {
  financing: FinancingRow;
  extras: ExtraPaymentRow[];
  paidNumbers: Set<number>;
  // Built from every recorded extra — the loan as it stands today. A
  // projection wanting a historical view (the report reads each loan as of
  // its month's end) rebuilds from `extras`, which is cheap and pure; what
  // is expensive, and what this saves, is the fetching.
  schedule: Schedule;
};

// Hydrate every active Financiamento of a space in a fixed number of
// queries, however many loans there are.
export async function getFinancingLedger(
  supabase: SupabaseClient,
  spaceId: string
): Promise<HydratedFinancing[]> {
  const { data: finData } = await supabase
    .from("financings")
    .select(FINANCING_COLUMNS)
    .eq("space_id", spaceId)
    .eq("active", true)
    .order("created_at", { ascending: false });

  const financings = (finData ?? []).map(mapFinancing);
  if (financings.length === 0) return [];

  const ids = financings.map((f) => f.id);

  const [extrasRes, paidRes] = await Promise.all([
    supabase
      .from("financing_extra_payments")
      .select("id, financing_id, date, amount, effect, notes")
      .in("financing_id", ids)
      .order("date", { ascending: true }),
    supabase
      .from("financing_installment_payments")
      .select("financing_id, installment_number")
      .in("financing_id", ids),
  ]);

  const extrasByFin = new Map<string, ExtraPaymentRow[]>();
  for (const r of extrasRes.data ?? []) {
    const e = mapExtraPayment(r);
    const list = extrasByFin.get(e.financing_id) ?? [];
    list.push(e);
    extrasByFin.set(e.financing_id, list);
  }

  const paidByFin = new Map<string, Set<number>>();
  for (const r of paidRes.data ?? []) {
    const fid = r.financing_id as string;
    const set = paidByFin.get(fid) ?? new Set<number>();
    set.add(Number(r.installment_number));
    paidByFin.set(fid, set);
  }

  return financings.map((financing) => {
    const extras = extrasByFin.get(financing.id) ?? [];
    return {
      financing,
      extras,
      paidNumbers: paidByFin.get(financing.id) ?? new Set<number>(),
      schedule: buildFinancingSchedule(financing, extras),
    };
  });
}

// --- Projection: one loan's standing today -------------------

// Progress and saldo devedor for a hydrated Financiamento. A thin wrapper
// over `summarizeFinancing`, and worth having: taking the three pieces
// separately let a caller pair a schedule with another loan's paid parcelas,
// and every caller was reassembling the same three anyway.
export function buildSummary(h: HydratedFinancing): FinancingSummary {
  return summarizeFinancing(h.schedule, h.paidNumbers, h.extras);
}

// --- Projection: the monthly report --------------------------

// Per-financing standing for a monthly report, plus the month's parcela and
// amortizações mapped as Conta/Despesa rows to fold into the report totals,
// so the PDF matches the on-screen monthly view.
//
// Everything is computed AS OF month-end: only amortizações dated on or
// before then shape the schedule, and only parcelas due by then count as
// paid — so a report for a past month reflects that month, not today. That
// is why this rebuilds the schedule from `extras` rather than reading the
// hydrated one, which is the loan as it stands now.
export function buildFinancingReport(
  ledger: HydratedFinancing[],
  year: number,
  month: number
): {
  financings: FinancingReportRow[];
  installmentRows: ReportFoldRow[];
  extraRows: ReportFoldRow[];
} {
  const ym = yearMonthKey(year, month);
  const { start, end } = getMonthRange(year, month);
  const monthEnd = end;

  const out: FinancingReportRow[] = [];
  const installmentRows: ReportFoldRow[] = [];
  const extraRows: ReportFoldRow[] = [];

  for (const {
    financing: f,
    extras: allExtras,
    paidNumbers: paidSet,
  } of ledger) {
    // Financings that hadn't started by the report month don't belong in it.
    if (f.start_date > monthEnd) continue;

    const extrasAsOf = allExtras.filter((e) => e.date <= monthEnd);
    const schedule = buildFinancingSchedule(f, extrasAsOf);
    const total = schedule.rows.length;

    // Paid as of month-end = paid parcelas whose scheduled date <= month-end.
    let paidCount = 0;
    let amortizedByPaid = 0;
    for (const row of schedule.rows) {
      if (paidSet.has(row.number) && row.date <= monthEnd) {
        paidCount += 1;
        amortizedByPaid += row.amortization;
      }
    }
    const extrasPaidSum = extrasAsOf.reduce((s, e) => s + e.amount, 0);
    const outstanding = Math.max(
      0,
      round2(schedule.totals.principal - amortizedByPaid - extrasPaidSum)
    );

    const monthRow = schedule.rows.find((r) => r.date.slice(0, 7) === ym);

    // Skip financings already settled before this month (no parcela now and
    // nothing left owed) — they'd just be noise in later reports.
    if (!monthRow && outstanding <= 0.005) continue;

    let installmentNumber: number | null = null;
    let installmentAmount: number | null = null;
    let installmentPaid = false;
    if (monthRow) {
      installmentNumber = monthRow.number;
      installmentAmount = monthRow.payment;
      installmentPaid = paidSet.has(monthRow.number);
      installmentRows.push({
        date: monthRow.date,
        name: `Financiamento ${f.name} (${monthRow.number}/${total})`,
        amount: monthRow.payment,
        paid: installmentPaid,
      });
    }

    for (const e of allExtras) {
      if (e.date >= start && e.date <= end) {
        extraRows.push({
          date: e.date,
          name: `Amortização — ${f.name}`,
          amount: e.amount,
          paid: true,
        });
      }
    }

    out.push({
      name: f.name,
      system: f.amortization_system,
      ratePercent: f.interest_rate,
      ratePeriod: f.rate_period,
      installmentNumber,
      installmentAmount,
      installmentPaid,
      paidCount,
      totalInstallments: total,
      percentComplete: total > 0 ? Math.round((paidCount / total) * 100) : 0,
      outstandingBalance: outstanding,
      payoffDate: schedule.rows[total - 1]?.date ?? f.start_date,
    });
  }

  return { financings: out, installmentRows, extraRows };
}

export async function getFinancingReport(
  supabase: SupabaseClient,
  spaceId: string,
  year: number,
  month: number
): Promise<{
  financings: FinancingReportRow[];
  installmentRows: ReportFoldRow[];
  extraRows: ReportFoldRow[];
}> {
  return buildFinancingReport(
    await getFinancingLedger(supabase, spaceId),
    year,
    month
  );
}

// --- Projection: the monthly view ----------------------------

// The parcela falling in the viewed month becomes a Conta; every
// amortização extraordinária dated inside it becomes a Despesa. A loan
// whose schedule reaches neither contributes nothing, which covers both a
// month before it started and one after it is settled.
export function buildMonthItems(
  ledger: HydratedFinancing[],
  year: number,
  month: number
): { bills: MortgageBillItem[]; expenses: MortgageExpenseItem[] } {
  const ym = yearMonthKey(year, month);
  const { start, end } = getMonthRange(year, month);

  const bills: MortgageBillItem[] = [];
  const expenses: MortgageExpenseItem[] = [];

  for (const { financing, extras, paidNumbers, schedule } of ledger) {
    // At most one for a monthly schedule.
    const row = schedule.rows.find((r) => r.date.slice(0, 7) === ym);
    if (row) {
      bills.push({
        financingId: financing.id,
        financingName: financing.name,
        installmentNumber: row.number,
        installmentsTotal: schedule.rows.length,
        date: row.date,
        amount: row.payment,
        paid: paidNumbers.has(row.number),
      });
    }

    for (const e of extras) {
      if (e.date >= start && e.date <= end) {
        expenses.push({
          id: e.id,
          financingId: financing.id,
          financingName: financing.name,
          date: e.date,
          amount: e.amount,
          effect: e.effect,
        });
      }
    }
  }

  return { bills, expenses };
}

// Monthly-view items for a space: the parcela of the month as a Conta, and
// that month's amortizações as Despesas.
export async function getFinancingMonthItems(
  supabase: SupabaseClient,
  spaceId: string,
  year: number,
  month: number
): Promise<{ bills: MortgageBillItem[]; expenses: MortgageExpenseItem[] }> {
  return buildMonthItems(
    await getFinancingLedger(supabase, spaceId),
    year,
    month
  );
}

// --- Projection: the overview of every loan ------------------

// What the Financiamentos page shows above its list of loans: every active
// Financiamento added together, as figures for the cards.
export type FinancingOverview = {
  // The sum of each loan card's Saldo devedor.
  outstandingBalance: number;
  // What the loans will still cost under the plan as recorded.
  totalToPay: number;
  // The interest inside Total a pagar ("dos quais R$ Y em juros").
  interestToPay: number;
  // Every parcela due in the given month, paid or not: the month's cash, as
  // the monthly view lists it among its contas.
  installmentsThisMonth: number;
  // Quitação: the "YYYY-MM" of the last parcela of the last loan, or null
  // once every parcela of every loan is marked paid. Keyed off the paid
  // marks rather than Saldo devedor reaching zero, which rounding can miss
  // by a few centavos.
  payoffMonth: string | null;
  // Economia com amortizações: what the amortizações extraordinárias saved,
  // against the same loans without any. A future-dated one counts, so
  // recording a plan shows what it would do before it is paid.
  savings: {
    // False before any amortização exists: the card invites a simulation
    // instead of showing a zero.
    hasExtras: boolean;
    interestSaved: number;
    // Parcelas rather than months: with several loans, "months earlier" is
    // ambiguous, since a shortened loan that does not end last leaves the
    // Quitação where it was. Parcelas add up cleanly.
    installmentsRemoved: number;
  };
  series: FinancingOverviewSeries;
};

// The months both overview charts draw, shared so a month sits at the same
// place in each. It is the plan: the schedule as recorded, future-dated
// amortizações included, not a reconstruction of when parcelas were paid.
export type FinancingOverviewSeries = {
  // In ledger order, which is also the order of the chart's colours.
  financings: { id: string; name: string }[];
  // Every month from the earliest first parcela to the latest last one.
  months: {
    month: string; // "YYYY-MM"
    // Keyed by loan id. A loan has no entry before its first parcela or
    // after its last.
    byFinancing: Record<string, { balance: number; payment: number }>;
  }[];
};

function buildOverviewSeries(
  ledger: HydratedFinancing[]
): FinancingOverviewSeries {
  let first: string | null = null;
  let last: string | null = null;
  for (const { schedule } of ledger) {
    if (schedule.rows.length === 0) continue;
    const from = schedule.rows[0].date.slice(0, 7);
    const to = schedule.rows[schedule.rows.length - 1].date.slice(0, 7);
    if (first === null || from < first) first = from;
    if (last === null || to > last) last = to;
  }

  const months: FinancingOverviewSeries["months"] = [];
  if (first !== null && last !== null) {
    for (let ym = first; ym <= last; ym = addMonthsYm(ym, 1)) {
      months.push({ month: ym, byFinancing: {} });
    }
  }

  // A monthly schedule has at most one row a month.
  const indexOf = new Map(months.map((m, i) => [m.month, i]));
  for (const { financing, schedule } of ledger) {
    for (const row of schedule.rows) {
      const i = indexOf.get(row.date.slice(0, 7));
      if (i === undefined) continue;
      months[i].byFinancing[financing.id] = {
        balance: row.balanceAfter,
        payment: row.payment,
      };
    }
  }

  return {
    financings: ledger.map(({ financing }) => ({
      id: financing.id,
      name: financing.name,
    })),
    months,
  };
}

export function buildFinancingOverview(
  ledger: HydratedFinancing[],
  year: number,
  month: number
): FinancingOverview {
  const ym = yearMonthKey(year, month);
  // Read the way `summarizeFinancing` reads it, so both agree on which
  // amortizações have already happened.
  const today = todayYmd();

  let outstandingBalance = 0;
  let totalToPay = 0;
  let interestToPay = 0;
  let installmentsThisMonth = 0;
  let payoffMonth: string | null = null;
  let settled = true;
  let hasExtras = false;
  let interestSaved = 0;
  let installmentsRemoved = 0;
  for (const h of ledger) {
    // Reusing the card's own figure is what keeps the two from disagreeing.
    outstandingBalance += buildSummary(h).outstandingBalance;

    for (const row of h.schedule.rows) {
      // Paid or not, so the figure does not shrink as the month is paid. A
      // Vencida from an earlier month is not this month's.
      if (row.date.slice(0, 7) === ym) installmentsThisMonth += row.payment;

      // Unpaid, not merely future: a Vencida is still owed, and leaving it
      // out would make being late look cheaper.
      if (h.paidNumbers.has(row.number)) continue;
      settled = false;
      totalToPay += row.payment;
      interestToPay += row.interest;
    }
    const last = h.schedule.rows.at(-1);
    if (last && (payoffMonth === null || last.date.slice(0, 7) > payoffMonth)) {
      payoffMonth = last.date.slice(0, 7);
    }

    // A planned amortização is money committed. The schedule already
    // shrank by it, so leaving it out would make planning ahead look free.
    for (const e of h.extras) {
      if (e.date > today) totalToPay += e.amount;
    }

    // The hydrated schedule holds every recorded amortização; the same loan
    // without them is a rebuild, which is pure and cheap.
    if (h.extras.length > 0) {
      hasExtras = true;
      const without = buildFinancingSchedule(h.financing, []);
      interestSaved += without.totals.interest - h.schedule.totals.interest;
      installmentsRemoved += without.rows.length - h.schedule.rows.length;
    }
  }
  return {
    outstandingBalance: round2(outstandingBalance),
    totalToPay: round2(totalToPay),
    interestToPay: round2(interestToPay),
    installmentsThisMonth: round2(installmentsThisMonth),
    payoffMonth: settled ? null : payoffMonth,
    savings: {
      hasExtras,
      interestSaved: round2(interestSaved),
      installmentsRemoved,
    },
    series: buildOverviewSeries(ledger),
  };
}

// --- Spend reporting -----------------------------------------
// Financiamento is a parallel ledger: installments are computed from the
// stored loan parameters rather than written to `entries`, so nothing that
// groups spending by Categoria could see it. For most households that means
// omitting the single largest outflow.
//
// This flattens a date range of financing activity into the same shape the
// category fold already consumes, so the fold itself needs no knowledge of
// financing at all — it just receives more rows.
//
// The schedule is built ONCE per financing and filtered by date. An earlier
// note assumed a range meant rebuilding it per month; it does not, because
// every row already carries its own date.

export type FinancingSpendRow = {
  id: string;
  name: string;
  date: string;
  kind: "bill" | "expense";
  template_id: null;
  category_id: string | null;
  amount: number;
  paid: boolean;
  skipped: false;
};

// The pure half: given a financing, its computed schedule, which
// installments are marked paid and its extra payments, produce the spend
// rows falling inside an inclusive date range. Separated from the fetch so
// the range boundaries and the paid filter are testable without a database —
// off-by-one date bugs are the whole risk here.
export function buildFinancingSpendRows(
  financing: Pick<FinancingRow, "id" | "name" | "category_id">,
  scheduleRows: { number: number; date: string; payment: number }[],
  paidNumbers: Set<number>,
  extras: Pick<ExtraPaymentRow, "id" | "date" | "amount">[],
  start: string,
  end: string
): FinancingSpendRow[] {
  const rows: FinancingSpendRow[] = [];
  // Dates are "YYYY-MM-DD", so string comparison is calendar comparison —
  // no Date construction, no UTC-midnight shift. Both ends inclusive, to
  // match the `gte`/`lte` the entries query uses.
  const inRange = (d: string) => d >= start && d <= end;

  // Installments count as Contas, and only once marked paid — the same rule
  // the fold applies to every other obligation. An unpaid future installment
  // is a commitment, not money that left.
  for (const row of scheduleRows) {
    if (!inRange(row.date)) continue;
    if (!paidNumbers.has(row.number)) continue;
    rows.push({
      id: `financing:${financing.id}:${row.number}`,
      name: `${financing.name} — parcela ${row.number}`,
      date: row.date,
      kind: "bill",
      template_id: null,
      category_id: financing.category_id,
      amount: row.payment,
      paid: true,
      skipped: false,
    });
  }

  // Amortizações extraordinárias are money already gone, recorded after the
  // fact — Despesas by the same reasoning one-off entries are, which is also
  // how the monthly view already presents them.
  for (const extra of extras) {
    if (!inRange(extra.date)) continue;
    rows.push({
      id: `financing-extra:${extra.id}`,
      name: `${financing.name} — amortização extraordinária`,
      date: extra.date,
      kind: "expense",
      template_id: null,
      category_id: financing.category_id,
      amount: extra.amount,
      paid: true,
      skipped: false,
    });
  }

  return rows;
}

// Every Financiamento's spend rows for one date range, flattened. The
// schedule is the hydrated one — the loan as it stands today — which is
// right here: this reports what was actually paid, and a payment recorded
// after the range still happened on its own date.
export function buildSpendRows(
  ledger: HydratedFinancing[],
  start: string,
  end: string
): FinancingSpendRow[] {
  return ledger.flatMap(({ financing, schedule, paidNumbers, extras }) =>
    buildFinancingSpendRows(
      financing,
      schedule.rows,
      paidNumbers,
      extras,
      start,
      end
    )
  );
}

export async function getFinancingSpendForRange(
  supabase: SupabaseClient,
  spaceId: string,
  start: string,
  end: string
): Promise<FinancingSpendRow[]> {
  return buildSpendRows(
    await getFinancingLedger(supabase, spaceId),
    start,
    end
  );
}
