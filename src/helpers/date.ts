import type { DayRange } from "./day-range";

// The household's only time zone: days turn over at midnight in São Paulo,
// for every user, on the server and in the browser alike.
export const HOUSEHOLD_TIME_ZONE = "America/Sao_Paulo";

const householdDate = new Intl.DateTimeFormat("en-US", {
  timeZone: HOUSEHOLD_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// Today's date as a "YYYY-MM-DD" string in São Paulo, not the process's
// local clock. Used for string-comparison against Postgres `date` columns
// (which come back as "YYYY-MM-DD") without going through Date parsing and
// its timezone traps.
export function todayYmd(): string {
  // Parts, not format(): a locale's layout has changed under browsers before.
  const parts = Object.fromEntries(
    householdDate.formatToParts(new Date()).map((p) => [p.type, p.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

// Today in São Paulo as numbers, for building URLs and month lists.
export function todayParts(): { year: number; month: number; day: number } {
  const [year, month, day] = todayYmd().split("-").map(Number);
  return { year, month, day };
}

// Current São Paulo year and month as a "YYYY-MM" string, matching the
// value format of a native <input type="month"> control.
export function currentYearMonth(): string {
  return todayYmd().slice(0, 7);
}

// Format a local Date as "YYYY-MM-DD" without going through UTC.
export function formatDateYmd(d: Date): string {
  const yyyy = String(d.getFullYear()).padStart(4, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

// Parse the year and month out of a "YYYY-MM-DD" string without timezone
// shifts. Returns null if the string isn't shaped right.
export function parseYearMonthFromYmd(
  ymd: string
): { year: number; month: number; day: number } | null {
  const parts = ymd.split("-");
  if (parts.length !== 3) return null;
  const [y, m, d] = parts.map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
    return null;
  }
  return { year: y, month: m, day: d };
}

// Return the inclusive "YYYY-MM-DD" bounds for the given calendar month.
// Example: getMonthRange(2026, 4) → { start: "2026-04-01", end: "2026-04-30" }.
// The end clamps to the actual last day of the month, handling leap years.
export function getMonthRange(
  year: number,
  month: number
): { start: string; end: string } {
  const lastDay = new Date(year, month, 0).getDate();
  const yyyy = String(year).padStart(4, "0");
  const mm = String(month).padStart(2, "0");
  return {
    start: `${yyyy}-${mm}-01`,
    end: `${yyyy}-${mm}-${String(lastDay).padStart(2, "0")}`,
  };
}

// Offset a "YYYY-MM" string by N months, returning a "YYYY-MM" string.
// Kept string-based to avoid timezone pitfalls with Postgres `date`
// columns.
export function addMonthsYm(ym: string, offset: number): string {
  const [y, m] = ym.split("-").map(Number);
  const absolute = y * 12 + (m - 1) + offset;
  const year = Math.floor(absolute / 12);
  const month = (absolute % 12) + 1;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

// "YYYY-MM" string for a given year/month.
export function yearMonthKey(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

// Offset a "YYYY-MM-DD" string by N months, preserving the day-of-month
// but clamping it to the target month's last day (e.g. the 31st + 1 month
// from January lands on Feb 28/29). String-based to dodge timezone traps —
// used to walk an amortization schedule from its start date.
export function addMonthsToYmd(ymd: string, offset: number): string {
  const parsed = parseYearMonthFromYmd(ymd);
  if (!parsed) return ymd;
  const absolute = parsed.year * 12 + (parsed.month - 1) + offset;
  const year = Math.floor(absolute / 12);
  const month = (absolute % 12) + 1;
  const daysInMonth = new Date(year, month, 0).getDate();
  const day = Math.min(parsed.day, daysInMonth);
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// Format a year/month as a human-readable Brazilian Portuguese label,
// e.g. (2026, 4) → "abril de 2026".
export function formatMonthLabel(year: number, month: number): string {
  return new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, 1));
}

// Spelled out rather than taken from Intl, whose pt-BR short month carries a
// trailing dot ("mar.") and can differ between the server's ICU and the
// browser's.
const SHORT_MONTHS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

// A "YYYY-MM" as an abbreviated Brazilian Portuguese month and four-digit
// year, e.g. "2041-03" -> "mar/2041". Compact enough for a card figure or a
// chart tooltip.
export function formatShortMonthYear(ym: string): string {
  const [year, month] = ym.split("-");
  return `${SHORT_MONTHS[Number(month) - 1]}/${year}`;
}

// A day within a month as a human-readable Brazilian Portuguese label,
// e.g. (2026, 9, 10) -> "10 de setembro". The year is left off because every
// caller so far is already inside a month whose year is on screen.
//
// Built from the year/month/day the caller already holds rather than from a
// "YYYY-MM-DD" string, so there is no UTC-midnight shift to correct for.
export function formatDayLabel(
  year: number,
  month: number,
  day: number
): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
  }).format(new Date(year, month - 1, day));
}

// A Período within a month as a human-readable Brazilian Portuguese label,
// e.g. (2026, 9, { from: 10, to: 15 }) -> "10 a 15 de setembro". A Período
// never spans two months, so the month is named once, at the end, where it
// reads as belonging to the whole span.
//
// Collapses to the single-day form when the ends coincide, which is not a
// special case so much as the same sentence with nothing to join: a Período
// of one day is the degenerate one, not a separate mode.
export function formatRangeLabel(
  year: number,
  month: number,
  range: DayRange
): string {
  const end = formatDayLabel(year, month, range.to);
  if (range.from === range.to) return end;
  return `${range.from} a ${end}`;
}

// Default "YYYY-MM-DD" date for a create-form whose page is viewing the
// given year/month. When that's the current month we want today's date so
// new entries land on the present day; for any other month today wouldn't
// fall inside it, so we fall back to the first of the viewed month (which
// keeps the entry visible on the page the user is on).
export function defaultEntryDate(year: number, month: number): string {
  const today = todayYmd();
  const parsed = parseYearMonthFromYmd(today);
  if (parsed && parsed.year === year && parsed.month === month) {
    return today;
  }
  return getMonthRange(year, month).start;
}

// Format a year/month into a "YYYY-MM-DD" string, clamping the day to
// the last day of the month when it's larger (e.g. dueDay 31 in February
// becomes the 28th or 29th).
export function dueDateFor(
  year: number,
  month: number,
  dueDay: number | null
): string | null {
  if (dueDay == null) return null;
  const daysInMonth = new Date(year, month, 0).getDate();
  const day = Math.min(dueDay, daysInMonth);
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// The day-of-month out of a "YYYY-MM-DD" string, or null if it isn't shaped
// like one. Read off the string rather than parsed into a Date, because
// `new Date("2026-04-01")` is UTC midnight and formats as 31 March in São
// Paulo. Returns a number so callers can key a calendar grid by it.
export function dayOfMonthFromYmd(ymd: string): number | null {
  const day = parseInt(ymd.split("-")[2], 10);
  return Number.isInteger(day) ? day : null;
}

// The calendar day before `ymd`, as "YYYY-MM-DD".
//
// Goes through UTC deliberately: Date.UTC and getUTC* are symmetric, so
// month ends, leap days and year boundaries fall out of the arithmetic
// without a local-timezone offset ever entering it. Building a local Date
// from parts and calling setDate would work too, but only until the process
// runs somewhere the date arithmetic crosses a DST boundary.
export function previousYmd(ymd: string): string {
  const parts = parseYearMonthFromYmd(ymd);
  // Throw rather than pass the input through. This value becomes the cutoff
  // every Obrigação is compared against, and digits sort before letters, so
  // a returned "nonsense" would satisfy `date <= cutoff` for every row in the
  // month — future ones included. A silent fallback here is an alert storm.
  if (!parts) throw new Error(`Not a date: ${ymd}`);
  const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  d.setUTCDate(d.getUTCDate() - 1);
  const yyyy = String(d.getUTCFullYear()).padStart(4, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}
