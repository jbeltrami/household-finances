"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveSession } from "@/helpers/session";
import { financingUrl, financingDetailUrl } from "@/helpers/paths";
import { FOREIGN_KEY_VIOLATION, plainFailure } from "@/lib/supabase/errors";
import { type FormState } from "../form-state";
import { parseFinancingFields } from "./_helpers";

export async function createFinancing(
  prevState: FormState,
  formData: FormData
): Promise<FormState> {
  void prevState;

  // Generated client-side so we don't need a .select() after insert (which
  // RLS would evaluate against the SELECT policy) — see the chicken-and-egg
  // gotcha: `redirect()` throws a sentinel, so catching it reads as failure.
  let newId = "";

  try {
    const supabase = await createClient();

    const session = await resolveSession(supabase);
    if (!session.ok) return { error: session.error };
    const { spaceId } = session;
    const f = parseFinancingFields(formData);

    newId = crypto.randomUUID();
    const { error } = await supabase.from("financings").insert({
      id: newId,
      space_id: spaceId,
      name: f.name,
      category_id: f.categoryId,
      principal: f.principal,
      interest_rate: f.interestRate,
      rate_period: f.ratePeriod,
      amortization_system: f.system,
      start_date: f.startDate,
      installments_total: f.installmentsTotal,
    });

    if (error?.code === FOREIGN_KEY_VIOLATION) {
      return { error: "Categoria inválida" };
    }
    if (error) {
      return { error: plainFailure("Falha ao salvar o financiamento", error) };
    }
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Algo deu errado" };
  }

  // redirect() throws a Next.js sentinel, so it must live outside the
  // try/catch or the success path would be mistaken for a failure.
  revalidatePath(financingUrl());
  redirect(financingDetailUrl(newId));
}
