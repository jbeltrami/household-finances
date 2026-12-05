// Postgres error codes the app reacts to (PostgREST passes them through as
// `error.code`).
export const UNIQUE_VIOLATION = "23505";
// Raised by the composite keys of migration 0018: a Categoria, Pagador or
// Financiamento from another space, or a Categoria of the wrong direction.
export const FOREIGN_KEY_VIOLATION = "23503";
// On a Receita, tells a refused Pagador from a refused Categoria. The name is
// asserted by supabase/checks/constraints.sql, so a rename fails db:check.
export const INCOME_PAYER_FK = "income_entries_payer_id_fkey";

// The user sees `message`, in plain Portuguese; the database's own wording
// goes to the server log only (CODING_STANDARDS.md, Vocabulary).
export function plainFailure(message: string, cause: unknown): string {
  console.error(`${message}:`, cause);
  return message;
}
