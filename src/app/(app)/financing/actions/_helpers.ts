// Non-"use server" helpers for the financing actions: field parsing.

import type { AmortizationSystem, RatePeriod } from "@/helpers/amortization";

// Matches the check constraint in migration 0017. The amortization loops run
// once per parcela, so a typo like 3 600 000 would stall every page and cron.
export const MAX_FINANCING_INSTALLMENTS = 600;

export type FinancingFields = {
  name: string;
  categoryId: string | null;
  principal: number;
  interestRate: number;
  ratePeriod: RatePeriod;
  system: AmortizationSystem;
  startDate: string;
  installmentsTotal: number;
};

// Validate and coerce the 5 simulator fields (+ name) from a submitted form.
// Throws a friendly pt-BR message on the first invalid field; the calling
// action catches it and returns it as form-state error.
export function parseFinancingFields(formData: FormData): FinancingFields {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Informe um nome para o financiamento");

  const principal = Number(formData.get("principal"));
  if (!Number.isFinite(principal) || principal <= 0) {
    throw new Error("Valor financiado inválido");
  }

  const interestRate = Number(formData.get("interest_rate"));
  if (!Number.isFinite(interestRate) || interestRate < 0) {
    throw new Error("Taxa de juros inválida");
  }

  const ratePeriod = String(formData.get("rate_period") ?? "");
  if (ratePeriod !== "monthly" && ratePeriod !== "annual") {
    throw new Error("Período da taxa inválido");
  }

  const system = String(formData.get("amortization_system") ?? "");
  if (system !== "sac" && system !== "price") {
    throw new Error("Sistema de amortização inválido");
  }

  const startDate = String(formData.get("start_date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    throw new Error("Data de início inválida");
  }

  const installmentsTotal = Number(formData.get("installments_total"));
  if (!Number.isInteger(installmentsTotal) || installmentsTotal <= 0) {
    throw new Error("Quantidade de parcelas inválida");
  }
  if (installmentsTotal > MAX_FINANCING_INSTALLMENTS) {
    throw new Error(
      `Um financiamento pode ter no máximo ${MAX_FINANCING_INSTALLMENTS} parcelas`
    );
  }

  const categoryRaw = formData.get("category_id")?.toString().trim();
  const categoryId = categoryRaw ? categoryRaw : null;

  return {
    name,
    categoryId,
    principal,
    interestRate,
    ratePeriod,
    system,
    startDate,
    installmentsTotal,
  };
}
