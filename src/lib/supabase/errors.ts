// Postgres error codes the app reacts to (PostgREST passes them through as
// `error.code`).
export const UNIQUE_VIOLATION = "23505";
// Raised by the composite keys of migration 0018: a Categoria, Pagador or
// Financiamento from another space, or a Categoria of the wrong direction.
export const FOREIGN_KEY_VIOLATION = "23503";
