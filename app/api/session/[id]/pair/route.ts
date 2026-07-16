import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-helpers";
import { buildPairs, pairKey, type PairingStudent } from "@/lib/pairing";

// POST /api/session/:id/pair
// Reads present students for this session, reads ALL pairing history ever
// (per product decision: no repeats across all terms/history), runs the
// tested pairing engine, and writes the resulting pairs — all inside one
// transaction so a partial write can never leave the DB in a half-paired state.
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const result = await requireAdmin();
  if ("error" in result) return result.error;

  const { id: sessionId } = await params;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const sessionRow = await client.query(
      `SELECT id, "domainMode" FROM "MockSession" WHERE id = $1 FOR UPDATE`,
      [sessionId]
    );
    if (sessionRow.rows.length === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }
    const domainMode = sessionRow.rows[0].domainMode as "same" | "cross";

    const existingPairs = await client.query(
      `SELECT id FROM "Pair" WHERE "mockSessionId" = $1`,
      [sessionId]
    );
    if (existingPairs.rows.length > 0) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        {
          error:
            "Pairs already exist for this session. Clear them first if you need to re-pair.",
        },
        { status: 409 }
      );
    }

    const presentRows = await client.query(
      `SELECT u.id, u.name, u.domain
       FROM "Attendance" a
       JOIN "User" u ON u.id = a."userId"
       WHERE a."mockSessionId" = $1 AND a.present = true AND u.active = true`,
      [sessionId]
    );
    const presentStudents: PairingStudent[] = presentRows.rows.map(r => ({
      id: r.id,
      name: r.name,
      domain: r.domain,
    }));

    if (presentStudents.length < 2) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Need at least 2 present students to generate pairs." },
        { status: 400 }
      );
    }

    // Pull every pair that has ever existed, across all sessions ever —
    // this is the entire no-repeat-ever history, read fresh inside the
    // transaction so a concurrent pairing run elsewhere can't race past it.
    const historyRows = await client.query(`SELECT "pairKey" FROM "Pair"`);
    const existingPairKeys = new Set<string>(
      historyRows.rows.map(r => r.pairKey as string)
    );

    const { pairs, unmatched } = buildPairs(
      presentStudents,
      domainMode,
      existingPairKeys
    );

    const insertedPairs: {
      id: string;
      personA: PairingStudent;
      personB: PairingStudent;
    }[] = [];

    for (const p of pairs) {
      const id = crypto.randomUUID();
      const key = pairKey(p.personA.id, p.personB.id);
      // The DB's own unique constraint on pairKey is the final backstop here —
      // if this insert somehow raced past the in-memory check above, Postgres
      // itself throws and the whole transaction rolls back rather than
      // silently succeeding with a repeat.
      await client.query(
        `INSERT INTO "Pair" (id, "mockSessionId", "personAId", "personBId", "pairKey")
         VALUES ($1, $2, $3, $4, $5)`,
        [id, sessionId, p.personA.id, p.personB.id, key]
      );
      insertedPairs.push({ id, personA: p.personA, personB: p.personB });
    }

    await client.query("COMMIT");

    return NextResponse.json({
      pairs: insertedPairs,
      unmatched,
    });
  } catch (e) {
    await client.query("ROLLBACK");
    const message =
      e instanceof Error && e.message.includes("Pair_pairKey_key")
        ? "A concurrent pairing run created a conflicting pair. Please retry."
        : "Failed to generate pairs. No changes were saved.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    client.release();
  }
}

// DELETE /api/session/:id/pair — clears pairs for a session so an admin can
// re-run pairing (e.g. attendance was wrong). Removes the pairs AND their
// history entries, since they never actually happened as scored rounds if
// no scorecards were ever submitted. If scorecards exist, refuses — that
// data is real and shouldn't silently vanish.
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const result = await requireAdmin();
  if ("error" in result) return result.error;
  const { id: sessionId } = await params;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const scorecardCheck = await client.query(
      `SELECT sc.id FROM "Scorecard" sc
       JOIN "Pair" p ON p.id = sc."pairId"
       WHERE p."mockSessionId" = $1
       LIMIT 1`,
      [sessionId]
    );
    if (scorecardCheck.rows.length > 0) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        {
          error:
            "This session already has submitted scores. Clearing pairs would orphan real scorecard data, so this is blocked.",
        },
        { status: 409 }
      );
    }
    await client.query(`DELETE FROM "Pair" WHERE "mockSessionId" = $1`, [
      sessionId,
    ]);
    await client.query("COMMIT");
    return NextResponse.json({ cleared: true });
  } catch (e) {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: "Failed to clear pairs." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
