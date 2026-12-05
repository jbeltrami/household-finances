import { createRequire } from "node:module";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const require = createRequire(import.meta.url);

// eslint-plugin-react's default `version: "detect"` walks the filesystem to
// find React, and that path calls `context.getFilename()` — removed in ESLint
// 10. The plugin's newest release (7.37.5) peers at `^9.7`, so there is no
// version of it that supports ESLint 10 and no upstream fix to wait for.
//
// Pinning the version short-circuits detection before it reaches the broken
// call (see getReactVersionFromContext: it only calls detectReactVersion when
// the setting is literally "detect"). Read from React's own package.json
// rather than hardcoded, so it cannot drift out of date.
const reactVersion = require("react/package.json").version;

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    settings: { react: { version: reactVersion } },
  },
  // Days turn over at midnight in São Paulo, not on the process's clock, so
  // "now" as a calendar day is read only in src/helpers/date.ts. A real
  // instant (a send timestamp, generated_at) disables this line with a reason.
  // The last selector keeps database wording out of user-facing messages.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/helpers/date.ts", "**/__tests__/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message:
            "A calendar day comes from todayYmd, todayParts or currentYearMonth in @/helpers/date.",
        },
        {
          selector:
            "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message:
            "A calendar day comes from todayYmd, todayParts or currentYearMonth in @/helpers/date.",
        },
        {
          selector: "Literal[value='America/Sao_Paulo']",
          message: "Use HOUSEHOLD_TIME_ZONE from @/helpers/date.",
        },
        // A refusal reaches the user in plain Portuguese, never in the
        // database's wording (CODING_STANDARDS.md, Vocabulary).
        {
          selector: "TemplateLiteral MemberExpression[property.name='message']",
          message:
            "Return plainFailure(message, error) from @/lib/supabase/errors: it logs the cause and shows only the message.",
        },
      ],
    },
  },
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Not application source: the teaching workspace's standalone lesson
    // assets and the ticket files. Linting them fails on rules that assume a
    // React/Next module context.
    "docs/**",
    ".scratch/**",
  ]),
]);

export default eslintConfig;
