import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_ROUTES = [
  "/",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/invite",
  "/activate",
  "/api/invitations/accept",
];

const NO_AUTH_PUBLIC_ROUTES = ["/invite", "/activate", "/api/invitations/accept"];

function matchesRoute(pathname: string, route: string) {
  return pathname === route || pathname.startsWith(`${route}/`);
}

function copyCookies(from: NextResponse, to: NextResponse) {
  from.cookies.getAll().forEach((cookie) => {
    to.cookies.set(cookie);
  });
  return to;
}

export async function updateSession(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !publicKey) {
    return NextResponse.next({ request });
  }

  const pathname = request.nextUrl.pathname;
  const isPublicRoute = PUBLIC_ROUTES.some((route) => matchesRoute(pathname, route));
  const isNoAuthPublicRoute = NO_AUTH_PUBLIC_ROUTES.some((route) =>
    matchesRoute(pathname, route),
  );

  if (isNoAuthPublicRoute) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(url, publicKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user ?? null;

  if (!user && !isPublicRoute) {
    if (pathname.startsWith("/api/")) {
      return copyCookies(
        supabaseResponse,
        NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
      );
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", pathname);
    }
    return copyCookies(supabaseResponse, NextResponse.redirect(loginUrl));
  }

  if (user) {
    // Role-based redirects are handled by the root page and per-page guards
    // (requireManager/requireUser), so no profile lookup is needed here.
    if (
      pathname === "/login" ||
      pathname.startsWith("/login/") ||
      pathname === "/forgot-password" ||
      pathname.startsWith("/forgot-password/")
    ) {
      const target = request.nextUrl.clone();
      target.pathname = "/";
      target.search = "";
      return copyCookies(supabaseResponse, NextResponse.redirect(target));
    }
  }

  return supabaseResponse;
}
