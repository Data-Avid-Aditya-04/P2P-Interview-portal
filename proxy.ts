import { auth } from "@/auth";
import { NextResponse } from "next/server";

// Runs before every matched request. Redirects unauthenticated PAGE requests
// to /login. This is deliberately page-only: API routes (/api/*) are
// excluded from the redirect logic below and instead rely entirely on their
// own per-route checks in lib/auth-helpers.ts, which return a real 401 JSON
// body. Redirecting an API call would send an HTML login page back to a
// fetch() call expecting JSON — confirmed by live-testing this exact route
// against a running server, where client components calling res.json() on
// a redirected response would fail with an unhelpful parse error instead of
// the clean {error: "Not signed in."} the routes are designed to return.
export default auth(req => {
  const isLoggedIn = !!req.auth;
  const isLoginPage = req.nextUrl.pathname === "/login";
  const isApiRoute = req.nextUrl.pathname.startsWith("/api");

  if (isApiRoute) return NextResponse.next();

  if (!isLoggedIn && !isLoginPage) {
    const loginUrl = new URL("/login", req.nextUrl.origin);
    return NextResponse.redirect(loginUrl);
  }

  if (isLoggedIn && isLoginPage) {
    return NextResponse.redirect(new URL("/dashboard", req.nextUrl.origin));
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    /*
     * Match all paths except:
     * - _next/static, _next/image (Next.js internals)
     * - favicon.ico, and other static assets
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
