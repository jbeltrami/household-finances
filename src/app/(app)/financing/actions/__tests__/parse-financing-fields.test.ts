import { describe, expect, it } from "vitest";
import { parseFinancingFields } from "../_helpers";

function form(installments: string): FormData {
  const fd = new FormData();
  fd.set("name", "Apartamento");
  fd.set("principal", "300000");
  fd.set("interest_rate", "1");
  fd.set("rate_period", "monthly");
  fd.set("amortization_system", "price");
  fd.set("start_date", "2026-01-10");
  fd.set("installments_total", installments);
  return fd;
}

describe("parseFinancingFields: parcela cap", () => {
  it("accepts 600 parcelas", () => {
    expect(parseFinancingFields(form("600")).installmentsTotal).toBe(600);
  });

  it("refuses 601 parcelas with a Portuguese message", () => {
    expect(() => parseFinancingFields(form("601"))).toThrow(
      "Um financiamento pode ter no máximo 600 parcelas"
    );
  });
});
