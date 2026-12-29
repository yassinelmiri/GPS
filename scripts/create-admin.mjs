import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;

if (!url || !serviceRoleKey || !email || !password) {
  throw new Error(
    "Missing NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL or ADMIN_PASSWORD.",
  );
}

if (password.length < 12) {
  throw new Error("ADMIN_PASSWORD must contain at least 12 characters.");
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: usersData, error: usersError } =
  await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
if (usersError) throw usersError;

let user = usersData.users.find(
  (item) => item.email?.toLowerCase() === email.toLowerCase(),
);

if (!user) {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: "super_admin" },
  });
  if (error) throw error;
  user = data.user;
} else {
  const { data, error } = await supabase.auth.admin.updateUserById(user.id, {
    password,
    email_confirm: true,
    app_metadata: { ...user.app_metadata, role: "super_admin" },
  });
  if (error) throw error;
  user = data.user;
}

const { error: profileError } = await supabase.from("profiles").upsert({
  id: user.id,
  full_name: "Platform Administrator",
});
if (profileError) throw profileError;

const slug = "fleetpilot-platform";
let { data: company, error: companyError } = await supabase
  .from("companies")
  .select("id")
  .eq("slug", slug)
  .maybeSingle();
if (companyError) throw companyError;

if (!company) {
  const { data, error } = await supabase
    .from("companies")
    .insert({ name: "FleetPilot Platform", slug })
    .select("id")
    .single();
  if (error) throw error;
  company = data;
}

const { error: membershipError } = await supabase
  .from("company_members")
  .upsert(
    { company_id: company.id, user_id: user.id, role: "super_admin" },
    { onConflict: "company_id,user_id" },
  );
if (membershipError) throw membershipError;

console.log(`Super admin account is ready: ${email}`);
