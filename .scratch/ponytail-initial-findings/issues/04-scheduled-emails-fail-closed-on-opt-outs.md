# 04: The scheduled emails fail closed on opt-outs

**What to build:** If the monthly report cannot read who opted out, it emails
everyone, including the people who switched it off. Make both scheduled jobs,
the daily Aviso and the monthly report, get their list of spaces to email from
one reader, and make that reader stop the run rather than guess.

The reader sits next to the cron authorizer and takes the opt-out column
(`monthly_report_enabled` or `overdue_alert_enabled`). It throws on a read
error from either the spaces list or the opt-outs, and both routes turn the
throw into a 500, as the Aviso route does today. A space with no settings row
is still opted in.

See decision 3 and stories 15–17 in `docs/specs/ponytail-initial-findings.md`.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] One reader returns the ids of the spaces to email for a given opt-out
      column. Both scheduled routes use it, and neither keeps its own copy.
- [ ] Opted-out spaces are excluded. A space with no settings row is included.
- [ ] A read error on the spaces or the settings makes the reader throw, and
      the route answers 500 without sending anything.
- [ ] The shared fake Supabase client can return a seeded error per table. The
      reader's tests use it.
- [ ] The whole suite, `typecheck` and `lint` pass.
