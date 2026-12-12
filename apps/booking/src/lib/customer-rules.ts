// The booking site's door to the shared customer rules (feat-024 spec 02/04).
// The logic lives ONCE in supabase/functions/_shared; this file only re-exports
// it (next.config has experimental.externalDir, so the import compiles).
export * from "../../../../supabase/functions/_shared/customer-rules";
export * from "../../../../supabase/functions/_shared/customer-money-rules";
