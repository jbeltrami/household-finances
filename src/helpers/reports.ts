// Report helpers — fetch the data shape needed to render a monthly
// PDF report and enumerate which past months have any data to report.

import type { SupabaseClient } from "@supabase/supabase-js";
import { addMonthsYm, getMonthRange, todayYmd } from "./date";
import { getEntriesForMonth } from "./ledger";
import { foldNonEmptyMonths } from "./report-months";
import { summarizeMonth, type MonthTotals } from "./month-summary";
import { getFinancingReport, type FinancingReportRow } from "./financing";
import { renderMonthlyReportPdf } from "@/lib/pdf/MonthlyReportPdf";
import type { ResolvedEntry } from "./types";
import { getCategories, getPayers } from "./taxonomy";
import { incomeDisplayLabel } from "./format";
import { plainFailure } from "@/lib/supabase/errors";

const REPORTS_BUCKET = "monthly-reports";

export function reportStoragePath(
  spaceId: string,
  year: number,
  month: number
): string {
  return `${spaceId}/${year}-${String(month).padStart(2, "0")}.pdf`;
}

export type ReportIncomeRow = {
  id: string;
  name: string;
  amount: number;
  expected_date: string;
  received: boolean;
};

// A bill/expense line in the report. Lighter than ResolvedEntry so financing
// installments and extra payments can sit alongside ledger entries.
export type ReportEntryRow = {
  date: string;
  name: string;
  amount: number;
  paid: boolean;
};

export type MonthlyReportData = {
  spaceName: string;
  year: number;
  month: number;
  bills: ReportEntryRow[];
  expenses: ReportEntryRow[];
  income: ReportIncomeRow[];
  financings: FinancingReportRow[];
  // The same figures the monthly view shows, from the same fold — so the PDF
  // and the screen agree by construction rather than by two implementations
  // happening to match.
  totals: MonthTotals;
};

// Fetch the full data needed to render a monthly report PDF for the
// given personal space + month. Returns null when the month has no
// data of any kind (no entries or income), which the caller treats
// as "skip — nothing to report".
export async function getMonthlyReportData(
  supabase: SupabaseClient,
  spaceId: string,
  year: number,
  month: number
): Promise<MonthlyReportData | null> {
  const { data: space } = await supabase
    .from("spaces")
    .select("name")
    .eq("id", spaceId)
    .single();
  if (!space) return null;

  // Reports are personal-space only — no shared-space aggregation.
  const resolved = await getEntriesForMonth(supabase, [spaceId], year, month);
  const resolvedBills = resolved.filter((e) => e.template_id != null);
  const resolvedExpenses = resolved.filter((e) => e.template_id == null);

  // Financings: the dedicated report section + the month's installment / extra
  // payments folded into bills/expenses so the report matches the monthly view.
  const fin = await getFinancingReport(supabase, spaceId, year, month);

  const toRow = (e: ResolvedEntry): ReportEntryRow => ({
    date: e.date,
    name: e.name,
    amount: e.amount,
    paid: e.paid,
  });
  const byDate = (a: ReportEntryRow, b: ReportEntryRow) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : 0;

  const bills: ReportEntryRow[] = [
    ...resolvedBills.map(toRow),
    ...fin.installmentRows,
  ].sort(byDate);
  const expenses: ReportEntryRow[] = [
    ...resolvedExpenses.map(toRow),
    ...fin.extraRows,
  ].sort(byDate);

  const { start, end } = getMonthRange(year, month);

  const { data: rawIncome } = await supabase
    .from("income_entries")
    .select("id, name, amount, expected_date, received, category_id, payer_id")
    .eq("space_id", spaceId)
    .gte("expected_date", start)
    .lte("expected_date", end)
    .order("expected_date", { ascending: true });

  // `name` is nullable, so the PDF composes the same label the monthly view
  // shows rather than printing an empty cell into an emailed report.
  const [incomeCategories, payers] = await Promise.all([
    getCategories(supabase, spaceId, "income", { includeInactive: true }),
    getPayers(supabase, spaceId, { includeInactive: true }),
  ]);
  const incomeCategoryById = new Map(incomeCategories.map((c) => [c.id, c]));
  const payerById = new Map(payers.map((p) => [p.id, p]));

  const income: ReportIncomeRow[] = (rawIncome ?? []).map((i) => ({
    id: i.id as string,
    name: incomeDisplayLabel({
      name: (i.name as string | null) ?? null,
      payer: i.payer_id ? (payerById.get(i.payer_id as string) ?? null) : null,
      category: i.category_id
        ? (incomeCategoryById.get(i.category_id as string) ?? null)
        : null,
    }),
    amount: Number(i.amount),
    expected_date: i.expected_date as string,
    received: i.received as boolean,
  }));

  if (
    bills.length === 0 &&
    expenses.length === 0 &&
    income.length === 0 &&
    fin.financings.length === 0
  ) {
    return null;
  }

  // Financiamento goes in through its own slot rather than pre-merged, so
  // the fold sees the same separation the monthly view gives it. The merged
  // `bills` and `expenses` above are for rendering the PDF's line tables.
  //
  // For a past month `netSoFar` collapses to received minus everything,
  // since every unpaid Conta is overdue by then — but that is a fact about
  // the calendar, not a licence to compute it differently.
  const totals = summarizeMonth({
    bills: resolvedBills.map(toRow),
    expenses: resolvedExpenses.map(toRow),
    income,
    financing: { bills: fin.installmentRows, expenses: fin.extraRows },
    today: todayYmd(),
  });

  return {
    spaceName: space.name as string,
    year,
    month,
    bills,
    expenses,
    income,
    financings: fin.financings,
    totals,
  };
}

// Enumerate past calendar months that contain any data for the given
// personal space. "Data" = at least one materialized entry or income
// row in the month, OR an active recurring template whose virtual
// expansion covers the month. Sorted newest first so the reports
// page can render directly.
export async function listNonEmptyPastMonths(
  supabase: SupabaseClient,
  spaceId: string
): Promise<{ year: number; month: number }[]> {
  const { data: space } = await supabase
    .from("spaces")
    .select("created_at")
    .eq("id", spaceId)
    .single();
  if (!space) return [];

  const spaceStartYm = (space.created_at as string).slice(0, 7);
  const today = todayYmd();
  const currentYm = today.slice(0, 7);
  const endYm = addMonthsYm(currentYm, -1);

  if (spaceStartYm > endYm) return [];

  const startDate = `${spaceStartYm}-01`;
  const currentMonthFirst = `${currentYm}-01`;

  const { data: entries } = await supabase
    .from("entries")
    .select("date")
    .eq("space_id", spaceId)
    .gte("date", startDate)
    .lt("date", currentMonthFirst);

  const { data: income } = await supabase
    .from("income_entries")
    .select("expected_date")
    .eq("space_id", spaceId)
    .gte("expected_date", startDate)
    .lt("expected_date", currentMonthFirst);

  // Active templates: every month their virtual expansion covers
  // counts as non-empty, since the report would include those rows.
  const { data: rawTemplates } = await supabase
    .from("recurring_bill_templates")
    .select("id, installments_total, installments_start_month")
    .eq("space_id", spaceId)
    .eq("active", true);

  const templates = (rawTemplates ?? []) as Array<{
    id: string;
    installments_total: number | null;
    installments_start_month: string | null;
  }>;

  const installmentTplIds = templates
    .filter((t) => t.installments_total != null)
    .map((t) => t.id);
  const paidCoveredByTpl = new Map<string, number>();
  const paidRowsByTpl = new Map<string, number>();
  if (installmentTplIds.length > 0) {
    const { data: paid } = await supabase
      .from("entries")
      .select("template_id, installments_covered")
      .in("template_id", installmentTplIds)
      .eq("paid", true);
    for (const r of paid ?? []) {
      const tid = r.template_id as string;
      const covered = (r.installments_covered as number) ?? 1;
      paidCoveredByTpl.set(tid, (paidCoveredByTpl.get(tid) ?? 0) + covered);
      paidRowsByTpl.set(tid, (paidRowsByTpl.get(tid) ?? 0) + 1);
    }
  }

  return foldNonEmptyMonths({
    spaceStartYm,
    endYm,
    datedMonths: [
      ...(entries ?? []).map((r) => (r.date as string).slice(0, 7)),
      ...(income ?? []).map((r) => (r.expected_date as string).slice(0, 7)),
    ],
    templates: templates.map((t) => ({
      installments_total: t.installments_total,
      installments_start_month: t.installments_start_month,
      paidCovered: paidCoveredByTpl.get(t.id) ?? 0,
      paidRows: paidRowsByTpl.get(t.id) ?? 0,
    })),
  });
}

// Render a PDF for the given month and persist it to storage + the
// monthly_reports table. Reused by the manual generate action, the
// "generate missing" loop, and (in Piece C) the cron handler.
//
// `dataSource` is the client used to read app data — typically a user-
// session client for manual flows (RLS-enforced) and the admin client
// for cron. `admin` is always the admin client; storage uploads and
// the monthly_reports upsert bypass RLS deliberately.
//
// Returns false when the month has no data to report (caller decides
// whether that's an error or an expected skip).
export async function performReportGeneration(
  dataSource: SupabaseClient,
  admin: SupabaseClient,
  spaceId: string,
  year: number,
  month: number
): Promise<{ generated: boolean }> {
  const data = await getMonthlyReportData(dataSource, spaceId, year, month);
  if (!data) return { generated: false };

  const pdf = await renderMonthlyReportPdf(data);
  const path = reportStoragePath(spaceId, year, month);

  const { error: uploadError } = await admin.storage
    .from(REPORTS_BUCKET)
    .upload(path, pdf, {
      contentType: "application/pdf",
      upsert: true,
    });
  if (uploadError) {
    throw new Error(plainFailure("Falha ao enviar o relatório", uploadError));
  }

  // Upsert WITHOUT sent_at — preserves any prior send timestamp on
  // regenerate. Piece B's email action sets sent_at separately.
  const { error: dbError } = await admin.from("monthly_reports").upsert(
    {
      space_id: spaceId,
      year,
      month,
      storage_path: path,
      // eslint-disable-next-line no-restricted-syntax -- an instant, not a calendar day
      generated_at: new Date().toISOString(),
    },
    { onConflict: "space_id,year,month" }
  );
  if (dbError) {
    throw new Error(plainFailure("Falha ao registrar o relatório", dbError));
  }

  return { generated: true };
}
