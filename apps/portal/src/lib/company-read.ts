import { supabaseUntyped } from "@/integrations/supabase/client";
import { makeCompanyReader } from "@/lib/company-batch";

/** Read some columns of the company record, together with whoever else asks right now. Answers like `.single()`. */
export const readCompany = makeCompanyReader((companyId, columns) =>
  supabaseUntyped.from("tenants").select(columns).eq("id", companyId).single(),
);
