"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { resolveSession } from "@/helpers/session";
import { monthUrl } from "@/helpers/paths";
import { isMonthLocked } from "@/helpers/lock";
import { type FormState } from "../form-state";
import { plainFailure } from "@/lib/supabase/errors";

const MIN_REASON_LENGTH = 5;

// Insert (or update) the month_unlocks row for the given (space, year,
// month). Once the row exists, isMonthLocked treats the month as
// editable. Rejects attempts to unlock current or future months — they
// aren't locked to begin with, so a row there is just noise.
export async function unlockMonth(
  year: number,
  month: number,
  prevState: FormState,
  formData: FormData
): Promise<FormState> {
  void prevState;

  try {
    const supabase = await createClient();

    const session = await resolveSession(supabase);
    if (!session.ok) return { error: session.error };
    const { spaceId, userId } = session;

    const reason = formData.get("reason")?.toString().trim();
    if (!reason)
      return { error: "O motivo é obrigatório para desbloquear o mês" };
    if (reason.length < MIN_REASON_LENGTH) {
      return {
        error: `Reason must be at least ${MIN_REASON_LENGTH} characters`,
      };
    }

    if (!isMonthLocked({ year, month, hasUnlock: false })) {
      return { error: "Este mês não está bloqueado" };
    }

    const { error } = await supabase.from("month_unlocks").upsert(
      {
        space_id: spaceId,
        year,
        month,
        reason,
        unlocked_by: userId,
      },
      { onConflict: "space_id,year,month" }
    );

    if (error)
      return { error: plainFailure("Falha ao desbloquear o mês", error) };

    revalidatePath(monthUrl(year, month));
    return { error: null };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Algo deu errado" };
  }
}
