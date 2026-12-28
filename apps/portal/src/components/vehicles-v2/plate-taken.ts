import { supabase } from "@/integrations/supabase/client";

/** Does another of the company's cars have this plate? Capitals don't matter, as in the database's own rule. */
export async function plateTaken(tenantId: string | undefined, plate: string, exceptId?: string): Promise<boolean> {
  const typed = plate.trim();
  if (!tenantId || !typed) return false;
  let query = supabase
    .from("vehicles")
    .select("id")
    .eq("tenant_id", tenantId)
    .ilike("reg", typed.replace(/[\\%_]/g, "\\$&"))
    .limit(1);
  if (exceptId) query = query.neq("id", exceptId);
  const { data } = await query;
  // A failed check never blocks: the save itself refuses a taken plate too.
  return !!data?.length;
}
