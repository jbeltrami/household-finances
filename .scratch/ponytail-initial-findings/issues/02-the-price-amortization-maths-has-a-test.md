# 02: The Price amortization maths has a test

**What to build:** The Price schedule sets the parcela the user sees every
month, and nothing would fail if it broke. Add a suite on the pure schedule
builder that pins the parcela amount, the payoff, and the conversion from an
annual rate to an effective monthly rate (the Brazilian compound conversion).

It is tests only. It goes in before the tickets that change financing code, as
their safety net. Prior art: the financing summary and overview suites, which
build schedules from the same engine.

See stories 36–37 and the testing decisions in
`docs/specs/ponytail-initial-findings.md`.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] 100 000 at 1% a month over 12 parcelas gives a parcela of 8 884.88 and a
      final balance of zero.
- [ ] An annual rate of 12.6825% converts to about 1% monthly, and the schedule
      built from it matches the monthly case.
- [ ] The suite fails if the Price formula or the rate conversion is broken.
- [ ] The whole suite, `typecheck` and `lint` pass.
