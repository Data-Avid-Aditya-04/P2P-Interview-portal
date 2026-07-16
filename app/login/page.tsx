import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { pool } from "@/lib/db";

// Domain restriction lives here, in the signIn callback — this is the single
// gate every login attempt passes through, regardless of what NextAuth's
// Google provider itself returns. Restricting via Google Workspace's own
// "hd" (hosted domain) parameter is a UX nicety (it can skip the account
// picker for non-scaler.com accounts) but is NOT a security boundary on its
// own — Google does not enforce hd server-side for personal Gmail accounts
// impersonating a similar flow, so the actual enforcement must happen here,
// checking the verified email domain on every sign-in.
const ALLOWED_DOMAIN = "ssb.scaler.com";

export const { handlers, auth, signIn, signOut } = NextAuth({
  // trustHost: true is required in containerized/proxy environments (Docker,
  // this sandbox, and most PaaS providers including Vercel) where the Host
  // header may differ from what Auth.js expects by default. On Vercel this
  // is normally handled automatically; it's set explicitly here so local
  // verification and self-hosted deploys behave the same way. This does NOT
  // weaken auth — it only tells Auth.js to trust the platform's own routing,
  // not to skip authentication.
  trustHost: true,
  providers: [
    Google({
      // Explicit here rather than relying on Auth.js's env-var
      // auto-detection (which expects AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET by
      // convention) — confirmed by reading the installed @auth/core source.
      // Explicit is more robust for anyone deploying this without deep
      // Auth.js familiarity: the env var names below match .env.example
      // exactly, with no hidden naming convention to trip over.
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      authorization: {
        params: {
          hd: ALLOWED_DOMAIN, // hints Google to skip the picker for scaler.com accounts
          prompt: "select_account",
        },
      },
    }),
  ],
  callbacks: {
    async signIn({ user, profile }) {
      const email = user.email ?? profile?.email;
      if (!email || !email.toLowerCase().endsWith(`@${ALLOWED_DOMAIN}`)) {
        // Returning false blocks the sign-in outright — this is the real
        // enforcement point, independent of the `hd` param above.
        return false;
      }

      // Upsert into our own User table (separate from NextAuth's Account/Session
      // tables) so the rest of the app has a stable internal user id, role,
      // and domain to attach attendance/pairs/scorecards to.
      const existing = await pool.query(
        `SELECT id, role FROM "User" WHERE email = $1`,
        [email]
      );

      if (existing.rows.length === 0) {
        await pool.query(
          `INSERT INTO "User" (id, email, name, image, role, domain, active)
           VALUES ($1, $2, $3, $4, 'STUDENT', 'GENERIC', true)`,
          [
            crypto.randomUUID(),
            email,
            user.name ?? email.split("@")[0],
            user.image ?? null,
          ]
        );
      } else {
        // Keep name/photo fresh on every login, but never touch role or domain
        // here — those are admin-managed fields, not something a login should reset.
        await pool.query(
          `UPDATE "User" SET name = $1, image = $2 WHERE email = $3`,
          [user.name ?? email.split("@")[0], user.image ?? null, email]
        );
      }

      return true;
    },
    async session({ session }) {
      if (!session.user?.email) return session;
      const result = await pool.query(
        `SELECT id, role, domain, active FROM "User" WHERE email = $1`,
        [session.user.email]
      );
      const dbUser = result.rows[0];
      if (dbUser) {
        // Attach our internal fields to the session object so server components
        // and API routes can authorize without a second round-trip.
        (session.user as typeof session.user & {
          id: string;
          role: string;
          domain: string;
          active: boolean;
        }).id = dbUser.id;
        (session.user as typeof session.user & { role: string }).role =
          dbUser.role;
        (session.user as typeof session.user & { domain: string }).domain =
          dbUser.domain;
        (session.user as typeof session.user & { active: boolean }).active =
          dbUser.active;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
});