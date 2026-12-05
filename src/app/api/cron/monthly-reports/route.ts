import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAuthorizedCron, optedInSpaceIds } from "@/lib/cron";
import { performReportGeneration } from "@/helpers/reports";
import { sendMonthlyReportForId } from "@/lib/email/send-monthly-report";
import { addMonthsYm, currentYearMonth } from "@/helpers/date";
import { baseUrlFrom } from "@/helpers/paths";

// Vercel Cron entry point — fires at 11:00 UTC on the 1st of each
// month (08:00 São Paulo). Generates and emails the previous month's
// report for every opted-in personal space. Idempotent: a retry
// safely skips already-sent spaces.
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const prevYm = addMonthsYm(currentYearMonth(), -1);
  const [year, month] = prevYm.split("-").map(Number);

  const admin = createAdminClient();

  let spaceIds: string[];
  try {
    spaceIds = await optedInSpaceIds(admin, "monthly_report_enabled");
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }

  const baseUrl = baseUrlFrom(
    request.headers.get("host"),
    request.headers.get("x-forwarded-proto")
  );
  if (!baseUrl) {
    return Response.json({ error: "Missing host header" }, { status: 400 });
  }

  let generated = 0;
  let sent = 0;
  let alreadySent = 0;
  let empty = 0;
  let failed = 0;

  for (const spaceId of spaceIds) {
    try {
      // Idempotency: skip if a sent_at exists for this (space, month).
      const { data: existing } = await admin
        .from("monthly_reports")
        .select("id, sent_at")
        .eq("space_id", spaceId)
        .eq("year", year)
        .eq("month", month)
        .maybeSingle();

      if (existing?.sent_at) {
        alreadySent += 1;
        continue;
      }

      let reportId = existing?.id as string | undefined;

      if (!reportId) {
        const result = await performReportGeneration(
          admin,
          admin,
          spaceId,
          year,
          month
        );
        if (!result.generated) {
          empty += 1;
          continue;
        }
        const { data: row } = await admin
          .from("monthly_reports")
          .select("id")
          .eq("space_id", spaceId)
          .eq("year", year)
          .eq("month", month)
          .single();
        if (!row) {
          failed += 1;
          continue;
        }
        reportId = row.id as string;
        generated += 1;
      }

      await sendMonthlyReportForId(admin, reportId, baseUrl);
      sent += 1;
    } catch (e) {
      console.error(`Cron failed for space ${spaceId}:`, e);
      failed += 1;
    }
  }

  return Response.json({
    runFor: prevYm,
    spaces: spaceIds.length,
    generated,
    sent,
    alreadySent,
    empty,
    failed,
  });
}
