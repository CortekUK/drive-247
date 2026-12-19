import { supabase } from '@/integrations/supabase/client';

/** Headers for the portal's `/api/esign/*` routes, which answer signed-in staff only (`lib/esign-staff.ts`). */
export async function esignHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}
