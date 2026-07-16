import { auth } from "@/auth";
import { NextResponse } from "next/server";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: "STUDENT" | "ADMIN";
  domain: string;
  active: boolean;
};

/**
 * Resolves the current session and returns the internal user record.
 * Every route that touches student data should call this first and bail
 * on `null` rather than trusting a client-supplied user id.
 */
export async function requireUser(): Promise<
  { user: SessionUser } | { error: NextResponse }
> {
  const session = await auth();
  if (!session?.user) {
    return { error: NextResponse.json({ error: "Not signed in." }, { status: 401 }) };
  }
  const user = session.user as unknown as SessionUser;
  if (!user.active) {
    return {
      error: NextResponse.json(
        { error: "This account has been deactivated. Contact your coordinator." },
        { status: 403 }
      ),
    };
  }
  return { user };
}

/**
 * Same as requireUser, but additionally requires ADMIN role. Used by every
 * roster-management and pairing-generation route, since the product decision
 * was "one coordinator/admin manages it all."
 */
export async function requireAdmin(): Promise<
  { user: SessionUser } | { error: NextResponse }
> {
  const result = await requireUser();
  if ("error" in result) return result;
  if (result.user.role !== "ADMIN") {
    return {
      error: NextResponse.json(
        { error: "This action requires admin access." },
        { status: 403 }
      ),
    };
  }
  return result;
}
