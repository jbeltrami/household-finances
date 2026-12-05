"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/helpers/session";
import { monthUrl } from "@/helpers/paths";
import { checkIncomeEntryEditable } from "@/helpers/lock";
import { plainFailure } from "@/lib/supabase/errors";

export async function deleteIncomeEntry(entryId: string): Promise<void> {
  const supabase = await createClient();

  await requireSession(supabase);

  const check = await checkIncomeEntryEditable(supabase, entryId);
  if (!check.ok) throw new Error(check.error);

  const { error } = await supabase
    .from("income_entries")
    .delete()
    .eq("id", entryId);

  if (error) throw new Error(plainFailure("Falha ao excluir a receita", error));

  revalidatePath(monthUrl(check.year, check.month));
}
