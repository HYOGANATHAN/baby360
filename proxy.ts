import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { HOME_ROUTE, LOGIN_ROUTE, isGuestOnlyRoute, isPublicRoute } from "@/lib/auth/routes";
import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * Proxy (ex-middleware) : rafraîchit la session Supabase et fait une
 * vérification « optimiste » des routes privées. La vraie vérification des
 * droits a lieu côté serveur (lib/auth/dal.ts) et dans la base (RLS).
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const env = getSupabaseEnv();

  if (!env) {
    if (pathname.startsWith("/configuration")) return NextResponse.next();
    return NextResponse.redirect(new URL("/configuration", request.url));
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(env.url, env.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, String(value)));
      },
    },
  });

  // Ne rien intercaler entre la création du client et cet appel (rafraîchissement du jeton).
  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(data?.claims?.sub);

  if (!isAuthenticated && !isPublicRoute(pathname)) {
    const url = new URL(LOGIN_ROUTE, request.url);
    if (pathname !== "/") url.searchParams.set("next", `${pathname}${search}`);
    return redirectWithCookies(url, response);
  }

  if (isAuthenticated && isGuestOnlyRoute(pathname)) {
    return redirectWithCookies(new URL(HOME_ROUTE, request.url), response);
  }

  return response;
}

function redirectWithCookies(url: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(url);
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sw.js|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
