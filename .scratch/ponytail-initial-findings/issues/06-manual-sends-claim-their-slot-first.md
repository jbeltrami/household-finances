# 06: Manual sends claim their slot first

**What to build:** The limit of three hand-sent emails an hour counts first and
records later, so a burst of simultaneous requests can all pass the count and
put the shared mailbox, and everyone's Avisos, at risk. Make a manual send claim
its slot before counting. A send that fails at the mail server must not use up
the user's allowance.

The check becomes claim-then-count:
1. Insert the space's `email_sends` row for this send.
2. Count the space's sends in the last hour with the existing window arithmetic.
3. If over the limit, delete the claimed row and refuse with the existing retry
   time.
4. If allowed, send. If the mail transport throws, delete the claimed row, so
   that `email_sends` keeps meaning "mail that went out".

The manual path no longer records the send a second time. The scheduled jobs
are unchanged: they never claim and never count, and they record after a
successful send. Accepted trade-off: two sends landing in the same instant at
the limit may both be refused. The limit is never exceeded.

See decision 6 and stories 30–33 in `docs/specs/ponytail-initial-findings.md`.

**Blocked by:** 04 (both extend the shared fake Supabase client).

**Status:** ready-for-agent

- [ ] Under the limit, the claimed row stays and the send is allowed.
- [ ] At the limit, the claimed row is deleted and the verdict refuses with the
      right retry time.
- [ ] A send whose mail transport throws leaves no `email_sends` row behind.
- [ ] A successful manual send leaves exactly one `email_sends` row.
- [ ] The scheduled jobs' recording is untouched.
- [ ] The fake Supabase client records deletes, and the tests above use it. The
      existing pure window tests are unchanged.
- [ ] The whole suite, `typecheck` and `lint` pass.
