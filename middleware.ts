import { ADMIN_COOKIE } from "./lib/admin";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_URL, SUPABASE_KEY } from "./lib/supabase/env";

export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) =>
          res.cookies.set(name, value, options),
        );
      },
    },
  });
  // Validate the signed, unexpired token for routing only. API handlers
  // still recheck the user and family membership. RLS guards client reads.
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  function redirect(url: URL) {
    const response = NextResponse.redirect(url);
    for (const cookie of res.cookies.getAll()) response.cookies.set(cookie);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  if (
    req.nextUrl.pathname === "/quest" &&
    userId &&
    req.cookies.get(ADMIN_COOKIE)?.value !== userId
  )
    return redirect(new URL("/", req.url));
  const isLogin = req.nextUrl.pathname.startsWith("/login");
  if (!userId && !isLogin) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    if (req.nextUrl.pathname === "/school-v2")
      url.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
    return redirect(url);
  }
  if (userId && isLogin) {
    const url = req.nextUrl.clone();
    const next = req.nextUrl.searchParams.get("next");
    if (next && (next === "/school-v2" || next.startsWith("/school-v2?"))) {
      const target = new URL(next, req.url);
      url.pathname = target.pathname;
      url.search = target.search;
    } else {
      url.pathname = "/";
      url.search = "";
    }
    return redirect(url);
  }
  return res;
}

export const config = {
  matcher: ["/", "/login", "/school-v2", "/books", "/quest"],
};
