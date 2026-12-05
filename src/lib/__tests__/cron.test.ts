import { describe, expect, it } from "vitest";
import { optedInSpaceIds } from "../cron";
import { fakeSupabase } from "@/helpers/__tests__/fake-supabase";

// The fake ignores filters, so `notification_settings` is seeded with what the
// `= false` filter would return: the opted-out rows only.
const spaces = [{ id: "a" }, { id: "b" }, { id: "c" }];

describe("optedInSpaceIds", () => {
  it("excludes opted-out spaces and includes spaces with no settings row", async () => {
    const { client } = fakeSupabase({
      spaces,
      notification_settings: [{ space_id: "b" }],
    });
    expect(await optedInSpaceIds(client, "monthly_report_enabled")).toEqual([
      "a",
      "c",
    ]);
  });

  it("throws when the opt-outs cannot be read", async () => {
    const { client } = fakeSupabase(
      { spaces, notification_settings: [] },
      { notification_settings: { message: "boom" } }
    );
    await expect(
      optedInSpaceIds(client, "overdue_alert_enabled")
    ).rejects.toThrow("boom");
  });

  it("throws when the spaces cannot be read", async () => {
    const { client } = fakeSupabase(
      { spaces: [], notification_settings: [] },
      { spaces: { message: "down" } }
    );
    await expect(
      optedInSpaceIds(client, "monthly_report_enabled")
    ).rejects.toThrow("down");
  });
});
