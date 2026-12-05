import { timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

// Authorize a Vercel Cron (or other server-to-server) request by comparing
// its Bearer token to CRON_SECRET.
//
// Fails CLOSED: if CRON_SECRET is unset, no request is authorized — so a
// missing env var can't be bypassed with a literal "Bearer undefined".
// Uses a constant-time comparison to avoid leaking the secret via timing.
export function isAuthorizedCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;

  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

// The ids of the spaces a scheduled job should email. No settings row means
// opted in, so it is every space minus the ones that switched `column` off.
//
// Fails CLOSED: a read error throws rather than reading as "nobody opted out",
// which would mail everyone who switched the email off. For the Aviso that
// repeats every day, since its run has no idempotency to stop it (ADR 0002).
export async function optedInSpaceIds(
  admin: SupabaseClient,
  column: "monthly_report_enabled" | "overdue_alert_enabled"
): Promise<string[]> {
  const { data: spaces, error: spacesError } = await admin
    .from("spaces")
    .select("id");
  if (spacesError) {
    // Cron-only: becomes a 500 and a log line, never a user message.
    // eslint-disable-next-line no-restricted-syntax
    throw new Error(`Failed to list spaces: ${spacesError.message}`);
  }

  const { data: optedOut, error: optedOutError } = await admin
    .from("notification_settings")
    .select("space_id")
    .eq(column, false);
  if (optedOutError) {
    // Cron-only: becomes a 500 and a log line, never a user message.
    // eslint-disable-next-line no-restricted-syntax
    throw new Error(`Failed to read opt-outs: ${optedOutError.message}`);
  }

  const optedOutIds = new Set(
    (optedOut ?? []).map((r) => r.space_id as string)
  );
  return (spaces ?? [])
    .map((s) => s.id as string)
    .filter((id) => !optedOutIds.has(id));
}
