"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/helpers/session";
import { monthUrl } from "@/helpers/paths";
import { checkEntryEditable } from "@/helpers/lock";
import { plainFailure } from "@/lib/supabase/errors";

// Delete a materialized entry. For one-offs this removes the row
// entirely. For template exceptions (paid, overridden, skipped rows)
// this returns the occurrence to pure-virtual state — next render,
// the template's default amount and date render the entry as if
// nothing had happened.
export async function deleteEntry(entryId: string): Promise<void> {
  const supabase = await createClient();

  await requireSession(supabase);

  const check = await checkEntryEditable(supabase, entryId);
  if (!check.ok) throw new Error(check.error);

  const { error } = await supabase.from("entries").delete().eq("id", entryId);

  if (error)
    throw new Error(plainFailure("Falha ao excluir o lançamento", error));

  revalidatePath(monthUrl(check.year, check.month));
}
