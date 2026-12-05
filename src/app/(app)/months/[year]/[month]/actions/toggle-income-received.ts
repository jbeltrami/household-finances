"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/helpers/session";
import { monthUrl } from "@/helpers/paths";
import { checkIncomeEntryEditable } from "@/helpers/lock";
import { plainFailure } from "@/lib/supabase/errors";

export async function toggleIncomeReceived(
  entryId: string,
  newReceived: boolean,
  formData: FormData
) {
  void formData;

  const supabase = await createClient();

  await requireSession(supabase);

  const check = await checkIncomeEntryEditable(supabase, entryId);
  if (!check.ok) throw new Error(check.error);

  const { error } = await supabase
    .from("income_entries")
    .update({ received: newReceived })
    .eq("id", entryId);

  if (error)
    throw new Error(plainFailure("Falha ao atualizar a receita", error));

  revalidatePath(monthUrl(check.year, check.month));
}
