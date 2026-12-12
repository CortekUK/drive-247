/**
 * Where the database is (production and staging). By default Supabase runs an edge function near
 * the visitor, so for anyone outside Europe each of its many small queries crosses an ocean.
 * `?forceFunctionRegion=` runs it here instead.
 */
export const DATABASE_REGION = "eu-west-2";
