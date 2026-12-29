import type { SupabaseClient } from "@supabase/supabase-js";

export async function hasModuleAccess(
  supabase: SupabaseClient,
  userId: string,
  companyId: string,
  role: string | null,
  moduleKey: string,
  manage = false,
): Promise<boolean> {
  if (role === "super_admin") return true;
  const { data, error } = await supabase
    .from("module_permissions")
    .select("module_key,can_view,can_manage")
    .eq("company_id", companyId)
    .eq("user_id", userId);
  if (error) throw error;
  if (role === "company_admin" && (data?.length ?? 0) === 0) return true;
  const permission = data?.find((item) => item.module_key === moduleKey);
  return Boolean(permission?.can_view && (!manage || permission.can_manage));
}
