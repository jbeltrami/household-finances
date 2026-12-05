import { NextRequest } from "next/server";
import { isAuthorizedCron, optedInSpaceIds } from "@/lib/cron";
import { sendOverdueAlertForSpace } from "@/lib/email/send-overdue-alert";
import { createAdminClient } from "@/lib/supabase/admin";
import { todayYmd } from "@/helpers/date";
import { baseUrlFrom } from "@/helpers/paths";

// Vercel Cron entry point — fires at 11:00 UTC daily (08:00 São Paulo).
// Emails every opted-in space's owner the Obrigações that are Vencida:
// Contas and parcelas de Financiamento alike, named, with the total.
//
// Stateless. Each run is a function of today's data alone, so an Obrigação
// left unpaid is mailed about again tomorrow and a send that fails is simply
// retried by the next run. Nothing records which Obrigações have been
// mentioned. See docs/adr/0002-avisos-are-stateless-and-repeat-daily.md.
//
// Authorizes itself: /api/* is excluded from the auth proxy, so a route that
// leans on the proxy is a route with no gate at all.
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const baseUrl = baseUrlFrom(
    request.headers.get("host"),
    request.headers.get("x-forwarded-proto")
  );
  if (!baseUrl) {
    return Response.json({ error: "Missing host header" }, { status: 400 });
  }

  // One clock reading for the whole run, so a run spanning midnight can't
  // summarise one space as of today and the next as of tomorrow.
  const today = todayYmd();

  const admin = createAdminClient();

  let spaceIds: string[];
  try {
    spaceIds = await optedInSpaceIds(admin, "overdue_alert_enabled");
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }

  let sent = 0;
  let empty = 0;
  let failed = 0;

  for (const spaceId of spaceIds) {
    // One space's failure must not cost every later space its Aviso.
    try {
      const result = await sendOverdueAlertForSpace(
        admin,
        spaceId,
        baseUrl,
        today
      );
      if (result.sent) sent += 1;
      else empty += 1;
    } catch (e) {
      console.error(`Aviso failed for space ${spaceId}:`, e);
      failed += 1;
    }
  }

  return Response.json({
    runDate: today,
    spaces: spaceIds.length,
    sent,
    empty,
    failed,
  });
}
