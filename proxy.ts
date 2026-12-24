import { type NextRequest, NextResponse } from "next/server";

/**
 * A quick first check only: no login cookie means straight to the login page.
 * Every admin page and action checks the login and access again itself.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === "/admin/login" || request.cookies.has("sangam_admin")) return NextResponse.next();
  if (pathname.startsWith("/admin/api/")) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  /* Form submissions carry on, so the page can say the person was signed out. */
  if (request.method !== "GET") return NextResponse.next();
  const url = new URL("/admin/login", request.url);
  if (pathname !== "/admin") url.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/admin", "/admin/:path*"] };
