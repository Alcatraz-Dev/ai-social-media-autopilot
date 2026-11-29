import { auth } from "@/lib/auth";

/**
 * Managed Neon Auth returns from Google/GitHub with a one-time verifier that
 * only the app's own origin can exchange for a session cookie. This middleware
 * performs that exchange (without it, social login lands back on /login with no
 * session) and redirects signed-out visitors away from app pages.
 *
 * API routes keep their own session checks, so they are listed as public here.
 */
export default auth.middleware({
  loginUrl: "/login",
  publicRoutes: [
    "/",
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password",
    "/privacy",
    "/terms",
    // Review links carry their own signature; no account should be needed to
    // look at a set someone sent over.
    "/review",
    "/api",
  ],
});

export const config = {
  matcher: [
    // Static assets and domain-verification files (e.g. the TikTok URL-property
    // .txt) must be served as-is, not redirected to the login page.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|txt)$).*)",
  ],
};
