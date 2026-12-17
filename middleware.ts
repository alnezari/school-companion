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
  const { data } = await supabase.auth.getUser();
  if (
    req.nextUrl.pathname === "/quest" &&
    data.user &&
    req.cookies.get(ADMIN_COOKIE)?.value !== data.user.id
  )
    return NextResponse.redirect(new URL("/", req.url));
  const isLogin = req.nextUrl.pathname.startsWith("/login");
  if (!data.user && !isLogin) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    if (req.nextUrl.pathname === "/school-v2")
      url.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
  if (data.user && isLogin) {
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
    return NextResponse.redirect(url);
  }
  return res;
}

export const config = {
  matcher: ["/", "/login", "/school-v2", "/books", "/quest"],
};
