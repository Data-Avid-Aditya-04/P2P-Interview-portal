import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/auth-helpers";
import { z } from "zod";

const CreateSessionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD"),
  domainMode: z.enum(["same", "cross"]),
  presentUserIds: z.array(z.string()).min(0),
});

// GET: list sessions (any signed-in user — students should be able to see
// session history for transparency, even though only admins create them).
export async function GET() {
  const result = await requireUser();
  if ("error" in result) return result.error;

  const rows = await pool.query(
    `SELECT id, date, "domainMode", "createdAt"
     FROM "MockSession"
     ORDER BY date DESC
     LIMIT 50`
  );
  return NextResponse.json({ sessions: rows.rows });
}

// POST: admin-only. Creates a session and records attendance in one transaction.
// Does NOT generate pairs yet — that's a separate endpoint, so an admin can
// review/adjust attendance before committing to pairs (pairs are what get
// checked into permanent no-repeat history, so this split matters).
export async function POST(req: NextRequest) {
  const result = await requireAdmin();
  if ("error" in result) return result.error;

  const body = await req.json();
  const parsed = CreateSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid session data.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { date, domainMode, presentUserIds } = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const sessionId = crypto.randomUUID();
    await client.query(
      `INSERT INTO "MockSession" (id, date, "domainMode", "createdById")
       VALUES ($1, $2, $3, $4)`,
      [sessionId, date, domainMode, result.user.id]
    );

    for (const userId of presentUserIds) {
      await client.query(
        `INSERT INTO "Attendance" (id, "mockSessionId", "userId", present)
         VALUES ($1, $2, $3, true)
         ON CONFLICT ("mockSessionId", "userId") DO UPDATE SET present = true`,
        [crypto.randomUUID(), sessionId, userId]
      );
    }

    await client.query("COMMIT");
    return NextResponse.json({ sessionId });
  } catch (e) {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: "Failed to create session. No changes were saved." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
