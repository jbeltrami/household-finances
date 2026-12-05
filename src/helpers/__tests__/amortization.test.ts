import { describe, expect, it } from "vitest";
import {
  buildSchedule,
  monthlyRate,
  type AmortizationInput,
} from "../amortization";

function price(overrides: Partial<AmortizationInput> = {}): AmortizationInput {
  return {
    principal: 100000,
    ratePercent: 1,
    ratePeriod: "monthly",
    system: "price",
    startDate: "2026-01-10",
    installments: 12,
    ...overrides,
  };
}

describe("buildSchedule — Price", () => {
  it("charges the same parcela every month and pays the loan off on the last", () => {
    const { rows } = buildSchedule(price());

    expect(rows).toHaveLength(12);
    // PMT = 100 000 · 0.01 / (1 − 1.01⁻¹²), the Tabela Price figure.
    for (const row of rows) expect(row.payment).toBe(8884.88);
    expect(rows[0].interest).toBe(1000);
    expect(rows[11].balanceAfter).toBe(0);
  });
});

describe("monthlyRate", () => {
  it("converts an annual rate by compounding, not by dividing by 12", () => {
    // 1.01¹² = 1.126825…, so 12.6825% a year is 1% a month.
    expect(monthlyRate(12.6825, "annual")).toBeCloseTo(0.01, 7);
  });

  it("builds the same schedule from the annual rate as from the monthly one", () => {
    const annual = buildSchedule(
      price({ ratePercent: 12.6825, ratePeriod: "annual" })
    );
    const monthly = buildSchedule(price());

    expect(annual.rows.map((r) => r.payment)).toEqual(
      monthly.rows.map((r) => r.payment)
    );
    expect(annual.rows.at(-1)?.balanceAfter).toBe(0);
  });
});
