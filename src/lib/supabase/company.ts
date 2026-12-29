import { createClient } from "@/lib/supabase/server";

export async function getCurrentCompany() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { supabase, user: null, companyId: null, role: null };

  const { data: membership, error } = await supabase
    .from("company_members")
    .select("company_id, role")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return {
    supabase,
    user,
    companyId: membership?.company_id ?? null,
    role: membership?.role ?? null,
  };
}
