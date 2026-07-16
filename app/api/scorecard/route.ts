import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth-helpers";
import { z } from "zod";

const Score = z.number().int().min(1).max(5);

const CardASchema = z.object({
  structure: Score,
  evidence: Score,
  relevance: Score,
  presence: Score,
  authenticity: Score,
  motivation: Score,
  problemSolving: Score,
});

const CardBSchema = z.object({
  questions: Score,
  probing: Score,
  listening: Score,
  tone: Score,
  pacing: Score,
  caseHandling: Score,
  feedback: Score,
});

const SubmitSchema = z.object({
  pairId: z.string(),
  roundNum: z.union([z.literal(1), z.literal(2)]),
  isInterviewer: z.boolean(), // true = submitting Card A, false = Card B
  scores: z.union([CardASchema, CardBSchema]),
  topStrength: z.string().max(2000).optional(),
  oneToImprove: z.string().max(2000).optional(),
});

const CARD_A_KEYS = [
  "structure",
  "evidence",
  "relevance",
  "presence",
  "authenticity",
  "motivation",
  "problemSolving",
] as const;

const CARD_B_KEYS = [
  "questions",
  "probing",
  "listening",
  "tone",
  "pacing",
  "caseHandling",
  "feedback",
] as const;

// POST: submit (or update, before both sides are locked) a scorecard.
// Enforces the product rule: "scores go live once both Card A and Card B
// for a round are submitted" — this route only ever writes the SUBMITTING
// person's own card. The pair's aggregate status (visible on leaderboard or
// not) is derived by checking whether the counterpart card also has
// submittedAt set, computed in the leaderboard query, not stored redundantly
// here where it could drift out of sync.
export async function POST(req: NextRequest) {
  const result = await requireUser();
  if ("error" in result) return result.error;
  const me = result.user;

  const body = await req.json();
  const parsed = SubmitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid scorecard data.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const { pairId, roundNum, isInterviewer, scores, topStrength, oneToImprove } =
    parsed.data;

  // Validate the score shape actually matches the card type being submitted —
  // zod's union already tried both, but we confirm it matched the RIGHT one,
  // since e.g. a Card B payload could theoretically validate against neither
  // shape's exact key set if fields were missing, and we want a precise error.
  const expectedKeys = isInterviewer ? CARD_A_KEYS : CARD_B_KEYS;
  const providedKeys = Object.keys(scores);
  const keysMatch =
    expectedKeys.length === providedKeys.length &&
    expectedKeys.every(k => providedKeys.includes(k));
  if (!keysMatch) {
    return NextResponse.json(
      {
        error: `Scores don't match the expected ${isInterviewer ? "Card A" : "Card B"} dimensions.`,
      },
      { status: 400 }
    );
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const pairRow = await client.query(
      `SELECT "personAId", "personBId" FROM "Pair" WHERE id = $1 FOR UPDATE`,
      [pairId]
    );
    if (pairRow.rows.length === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Pair not found." }, { status: 404 });
    }
    const { personAId, personBId } = pairRow.rows[0];
    if (me.id !== personAId && me.id !== personBId) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "You are not part of this pair." },
        { status: 403 }
      );
    }

    // Determine roles for THIS round. roundNum 1 = as originally paired
    // (personA interviews personB). roundNum 2 = swapped.
    const interviewerId = roundNum === 1 ? personAId : personBId;
    const intervieweeId = roundNum === 1 ? personBId : personAId;

    const givenById = me.id;
    // Card A (isInterviewer=true) is filled BY the interviewer, ABOUT the interviewee.
    // Card B (isInterviewer=false) is filled BY the interviewee, ABOUT the interviewer.
    const expectedGivenBy = isInterviewer ? interviewerId : intervieweeId;
    if (givenById !== expectedGivenBy) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        {
          error: isInterviewer
            ? "Only the interviewer for this round can submit Card A."
            : "Only the interviewee for this round can submit Card B.",
        },
        { status: 403 }
      );
    }
    const receivedById = isInterviewer ? intervieweeId : interviewerId;

    const scoreValues = scores as Record<string, number>;
    const total = Object.values(scoreValues).reduce((sum, v) => sum + v, 0);

    const columns = isInterviewer ? CARD_A_KEYS : CARD_B_KEYS;
    const columnValues = columns.map(k => scoreValues[k]);

    // Build ONE parameter array and reuse the same $-indices in both the
    // INSERT and the ON CONFLICT DO UPDATE clause. Constructing two
    // independently-numbered fragments (as an earlier draft of this route
    // did) is exactly the kind of bug that reads correctly but silently
    // corrupts data — verified against a live Postgres instance during
    // development, where it surfaced immediately as a type-mismatch error.
    // Param order: [id, pairId, roundNum, givenById, receivedById, isInterviewer,
    //               ...columnValues, topStrength, oneToImprove, total]
    const newId = crypto.randomUUID();
    const params = [
      newId,
      pairId,
      roundNum,
      givenById,
      receivedById,
      isInterviewer,
      ...columnValues,
      topStrength ?? null,
      oneToImprove ?? null,
      total,
    ];

    const idIdx = 1;
    const pairIdIdx = 2;
    const roundNumIdx = 3;
    const givenByIdx = 4;
    const receivedByIdx = 5;
    const isInterviewerIdx = 6;
    const firstColumnIdx = 7; // columnValues start here
    const topStrengthIdx = firstColumnIdx + columns.length;
    const oneToImproveIdx = topStrengthIdx + 1;
    const totalIdx = oneToImproveIdx + 1;

    const insertColumns = columns.map(k => `"${k}"`).join(", ");
    const insertPlaceholders = columns
      .map((_, i) => `$${firstColumnIdx + i}`)
      .join(", ");
    const columnAssignments = columns
      .map((k, i) => `"${k}" = $${firstColumnIdx + i}`)
      .join(", ");

    // Upsert on the (pairId, roundNum, isInterviewer) unique constraint —
    // lets someone correct a misclick BEFORE the round is fully locked.
    // Once both cards for a round are submitted we treat the round as
    // final in the UI (not editable), enforced client-side; the DB still
    // allows an admin-assisted correction via direct update if truly needed.
    await client.query(
      `INSERT INTO "Scorecard"
         (id, "pairId", "roundNum", "givenById", "receivedById", "isInterviewer",
          ${insertColumns}, "topStrength", "oneToImprove", total, "submittedAt")
       VALUES ($${idIdx}, $${pairIdIdx}, $${roundNumIdx}, $${givenByIdx}, $${receivedByIdx}, $${isInterviewerIdx},
               ${insertPlaceholders}, $${topStrengthIdx}, $${oneToImproveIdx}, $${totalIdx}, now())
       ON CONFLICT ("pairId", "roundNum", "isInterviewer")
       DO UPDATE SET ${columnAssignments},
                      "topStrength" = $${topStrengthIdx},
                      "oneToImprove" = $${oneToImproveIdx},
                      total = $${totalIdx},
                      "submittedAt" = now(),
                      "updatedAt" = now()`,
      params
    );

    // Update pair status for quick filtering elsewhere (dashboard "in progress"
    // views) — this is a convenience denormalization, not the source of truth
    // for "is this round scored" (that's always derived from submittedAt on
    // both cards, computed at read time in the leaderboard/analytics queries).
    const bothCardsRound1 = await client.query(
      `SELECT COUNT(*) FROM "Scorecard" WHERE "pairId" = $1 AND "roundNum" = 1 AND "submittedAt" IS NOT NULL`,
      [pairId]
    );
    const bothCardsRound2 = await client.query(
      `SELECT COUNT(*) FROM "Scorecard" WHERE "pairId" = $1 AND "roundNum" = 2 AND "submittedAt" IS NOT NULL`,
      [pairId]
    );
    const r1Complete = Number(bothCardsRound1.rows[0].count) === 2;
    const r2Complete = Number(bothCardsRound2.rows[0].count) === 2;
    const newStatus = r2Complete
      ? "COMPLETE"
      : r1Complete
        ? "ROUND1_DONE"
        : "PENDING";
    await client.query(`UPDATE "Pair" SET status = $1 WHERE id = $2`, [
      newStatus,
      pairId,
    ]);

    await client.query("COMMIT");
    return NextResponse.json({ total, status: newStatus });
  } catch (e) {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: "Failed to save scorecard. Please try again." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
