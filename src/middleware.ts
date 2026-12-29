import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const isDashboard = request.nextUrl.pathname.startsWith("/dashboard");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Let the login page render so configuration errors can be diagnosed there.
  if (!url || !key) {
    if (isDashboard) {
      const target = request.nextUrl.clone();
      target.pathname = "/login";
      return NextResponse.redirect(target);
    }
    return response;
  }

  try {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookies: {
            name: string;
            value: string;
            options?: CookieOptions;
          }[],
        ) {
          cookies.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          response = NextResponse.next({ request });

          cookies.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    });

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    // A failed auth lookup must not crash middleware. Keep dashboard protected.
    if (error && isDashboard) {
      const target = request.nextUrl.clone();
      target.pathname = "/login";
      return NextResponse.redirect(target);
    }

    if (isDashboard && !user) {
      const target = request.nextUrl.clone();
      target.pathname = "/login";
      return NextResponse.redirect(target);
    }

    if (isDashboard && user) {
      const moduleRoutes: Record<string,string> = {
        "/dashboard":"dashboard",
        "/dashboard/vehicles":"vehicles",
        "/dashboard/map":"map",
        "/dashboard/gps-devices":"gps_devices",
        "/dashboard/trips":"trips",
        "/dashboard/drivers":"drivers",
        "/dashboard/alerts":"alerts",
        "/dashboard/maintenance":"maintenance",
        "/dashboard/geofences":"geofences",
        "/dashboard/reports":"reports",
        "/dashboard/team":"team",
        "/dashboard/invoices":"invoices",
        "/dashboard/appearance":"appearance",
      };
      const path = request.nextUrl.pathname;
      const moduleKey = Object.entries(moduleRoutes).find(([route]) => path === route || (route !== "/dashboard" && path.startsWith(route + "/")))?.[1];
      if (moduleKey) {
        const { data: membership } = await supabase.from("company_members")
          .select("company_id,role").eq("user_id",user.id).order("created_at",{ascending:true}).limit(1).maybeSingle();
        if (membership && membership.role !== "super_admin") {
          const { data: permissions } = await supabase.from("module_permissions")
            .select("module_key,can_view").eq("company_id",membership.company_id).eq("user_id",user.id);
          const hasExplicitPermissions = (permissions ?? []).length > 0;
          const allowed = membership.role === "company_admin" && !hasExplicitPermissions
            ? true
            : Boolean((permissions ?? []).some(p => p.module_key === moduleKey && p.can_view));
          if (!allowed) {
            const target = request.nextUrl.clone();
            target.pathname = "/dashboard";
            target.searchParams.set("access","denied");
            return NextResponse.redirect(target);
          }
        }
      }
    }

    if (request.nextUrl.pathname === "/login" && user) {
      const target = request.nextUrl.clone();
      target.pathname = "/dashboard";
      return NextResponse.redirect(target);
    }
  } catch {
    // Supabase/network/configuration failures should not cause a Vercel 500.
    if (isDashboard) {
      const target = request.nextUrl.clone();
      target.pathname = "/login";
      return NextResponse.redirect(target);
    }
  }

  return response;
}

export const config = {
  matcher: ["/dashboard/:path*", "/login"],
};
