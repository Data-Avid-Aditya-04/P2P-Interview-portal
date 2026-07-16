import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser, requireAdmin } from "@/lib/auth-helpers";
import { z } from "zod";

const DOMAINS = [
  "MARKETING",
  "FOUNDERS_OFFICE",
  "PRODUCT",
  "SALES",
  "CONSULTING",
  "GENERIC",
] as const;

const AddStudentSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(200),
  domain: z.enum(DOMAINS).default("GENERIC"),
});

const BulkAddSchema = z.object({
  students: z.array(AddStudentSchema).min(1).max(500),
});

// GET: any signed-in, active user can view the roster (students need to see
// who's in the same session; only mutation is admin-gated).
export async function GET() {
  const result = await requireUser();
  if ("error" in result) return result.error;

  const rows = await pool.query(
    `SELECT id, email, name, image, role, domain, active, "createdAt"
     FROM "User"
     WHERE active = true
     ORDER BY name ASC`
  );
  return NextResponse.json({ students: rows.rows });
}

// POST: admin-only. Accepts either a single student or a bulk array.
export async function POST(req: NextRequest) {
  const result = await requireAdmin();
  if ("error" in result) return result.error;

  const body = await req.json();
  const parsed = BulkAddSchema.safeParse(
    Array.isArray(body?.students) ? body : { students: [body] }
  );

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid student data.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const client = await pool.connect();
  const added: string[] = [];
  const skipped: string[] = [];
  try {
    await client.query("BEGIN");
    for (const s of parsed.data.students) {
      const email = s.email.toLowerCase().trim();
      if (!email.endsWith("@scaler.com")) {
        skipped.push(`${email} (not a scaler.com address)`);
        continue;
      }
      const existing = await client.query(
        `SELECT id FROM "User" WHERE email = $1`,
        [email]
      );
      if (existing.rows.length > 0) {
        // Reactivate + update domain if they'd been soft-deleted before,
        // rather than erroring — an admin re-adding someone is a common case.
        await client.query(
          `UPDATE "User" SET active = true, domain = $1, name = $2 WHERE email = $3`,
          [s.domain, s.name, email]
        );
        skipped.push(`${email} (already existed — reactivated instead)`);
        continue;
      }
      await client.query(
        `INSERT INTO "User" (id, email, name, role, domain, active)
         VALUES ($1, $2, $3, 'STUDENT', $4, true)`,
        [crypto.randomUUID(), email, s.name, s.domain]
      );
      added.push(email);
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: "Failed to add students. No changes were saved." },
      { status: 500 }
    );
  } finally {
    client.release();
  }

  return NextResponse.json({ added, skipped });
}
