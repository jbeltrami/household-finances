import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  currentYearMonth,
  formatDayLabel,
  formatRangeLabel,
  previousYmd,
  todayYmd,
} from "../date";
import { isMonthLocked } from "../lock";
import { computeBiweeklyAnchor } from "@/app/(app)/bills/actions/_helpers";

// The suite runs in UTC (vitest.config.ts), so these fail if a helper reads
// the process's clock instead of São Paulo's.
describe("today is the São Paulo date", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  describe("at 22:30 on 30 November in São Paulo (already 1 December in UTC)", () => {
    beforeEach(() => vi.setSystemTime(new Date("2026-12-01T01:30:00Z")));

    it("today is the 30th", () => {
      expect(todayYmd()).toBe("2026-11-30");
    });

    it("the current month is November", () => {
      expect(currentYearMonth()).toBe("2026-11");
    });

    it("November is not locked", () => {
      expect(isMonthLocked({ year: 2026, month: 11, hasUnlock: false })).toBe(
        false
      );
    });

    // Monday the 30th, not the Monday after UTC's Tuesday.
    it("a biweekly Conta on Mondays anchors on today", () => {
      expect(computeBiweeklyAnchor(1)).toBe("2026-11-30");
    });
  });

  describe("just after midnight on 1 December in São Paulo", () => {
    beforeEach(() => vi.setSystemTime(new Date("2026-12-01T03:00:30Z")));

    it("today is the 1st", () => {
      expect(todayYmd()).toBe("2026-12-01");
    });

    it("the current month is December", () => {
      expect(currentYearMonth()).toBe("2026-12");
    });

    it("November is locked", () => {
      expect(isMonthLocked({ year: 2026, month: 11, hasUnlock: false })).toBe(
        true
      );
    });

    it("a biweekly Conta on Mondays anchors on the next Monday", () => {
      expect(computeBiweeklyAnchor(1)).toBe("2026-12-07");
    });
  });
});

describe("previousYmd", () => {
  it("steps back a day inside a month", () => {
    expect(previousYmd("2026-04-15")).toBe("2026-04-14");
  });

  // The Aviso's cutoff is yesterday, so on the 1st it lands in the previous
  // month — the month that has just locked. That is the intended behaviour,
  // not an edge to guard against: nothing in the current month is Vencida yet.
  it("crosses into the previous month", () => {
    expect(previousYmd("2026-05-01")).toBe("2026-04-30");
  });

  it("crosses a year boundary", () => {
    expect(previousYmd("2026-01-01")).toBe("2025-12-31");
  });

  it("handles a leap day", () => {
    expect(previousYmd("2028-03-01")).toBe("2028-02-29");
  });

  it("handles a non-leap February", () => {
    expect(previousYmd("2026-03-01")).toBe("2026-02-28");
  });

  // The cutoff is compared against every Obrigação's date, and digits sort
  // before letters — so passing a non-date through would make "2026-12-31 <=
  // nonsense" true and report the whole month as Vencida.
  it("throws rather than pass a non-date through as a cutoff", () => {
    expect(() => previousYmd("nonsense")).toThrow("Not a date");
  });
});

describe("formatDayLabel", () => {
  it("names a day within its month", () => {
    expect(formatDayLabel(2026, 9, 10)).toBe("10 de setembro");
  });
});

describe("formatRangeLabel", () => {
  it("collapses to the single-day form when the ends coincide", () => {
    expect(formatRangeLabel(2026, 9, { from: 10, to: 10 })).toBe(
      "10 de setembro"
    );
  });

  it("names both ends of a span", () => {
    expect(formatRangeLabel(2026, 9, { from: 10, to: 15 })).toBe(
      "10 a 15 de setembro"
    );
  });

  // A Período never spans two months, so the month is named once, at the end,
  // where it reads as belonging to the whole span.
  it("names the month once, over a span covering it", () => {
    expect(formatRangeLabel(2026, 2, { from: 1, to: 28 })).toBe(
      "1 a 28 de fevereiro"
    );
  });
});
