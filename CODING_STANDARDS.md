# Coding standards

Read at review time. Every rule here is a judgement call. The mechanical rules
are enforced by `eslint.config.mjs`, and a reviewer can leave those to it.

## Calendar days and instants

- A calendar day travels as a `"YYYY-MM-DD"` or `"YYYY-MM"` string, or as
  `{ year, month }` numbers, and is compared as a string. A `Date` holds an
  instant: a send time, `generated_at`, a rate-limit window.
- "Today" and "this month" are the São Paulo date, read through
  `src/helpers/date.ts`. Lint catches `new Date()` and `Date.now()`; flag any
  other route to the process's clock, and any `eslint-disable` of that rule
  whose value ends up as a day.
- Conversions between day strings and numbers live in `src/helpers/date.ts`.
  The same conversion written inline in a second place belongs there.

## Vocabulary

- Names, UI copy and test names use the terms in `CONTEXT.md`. Code uses the
  entry's `code:` name (an Aviso is `alert` in code). Flag every _Avoid_ word.
- The UI is pt-BR only. A refusal reaches the user as a plain Portuguese
  message. Lint keeps database wording out (`plainFailure`); flag English or
  jargon in a message it cannot see.

## Decisions

- `docs/adr/` records decisions that would otherwise look arbitrary. Flag a
  change that contradicts one and name the ADR. Going against an ADR means
  writing a new one that supersedes it.
- The two that a new feature most often meets: 0003, where admin-client code
  takes a `spaceId` only from `requireSession` or `resolveSession`; and 0004,
  where every API route authenticates itself in its handler.

## Comments

- A comment says why: the constraint, the trade-off, the bug it avoids. Match
  the surrounding file's register. Flag a comment that restates the code.

## Tests

- Tests assert what is visible from outside the module: a date string, a
  refusal message, which rows were written or deleted. Each would go red if the
  bug it guards came back.
- Time is pinned with vitest's fake timers. The suite runs in UTC
  (`vitest.config.ts`), so a test of São Paulo dates needs no zone setup of its
  own.
