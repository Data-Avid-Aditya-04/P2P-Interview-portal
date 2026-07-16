import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth-helpers";

// GET /api/my-pairs?date=YYYY-MM-DD (defaults to today)
// Returns every pair the current user is part of for the given date, plus
// enough info for the scoring UI to know which card (A or B) they should
// fill for each round, and whether it's already been submitted.
export async function GET(req: Request) {
  const result = await requireUser();
  if ("error" in result) return result.error;
  const me = result.user;

  const url = new URL(req.url);
  const date = url.searchParams.get("date") ?? new Date().toISOString().slice(0, 10);

  const rows = await pool.query(
    `SELECT
       p.id AS pair_id,
       p.status,
       ua.id AS person_a_id, ua.name AS person_a_name, ua.domain AS person_a_domain,
       ub.id AS person_b_id, ub.name AS person_b_name, ub.domain AS person_b_domain,
       ms.date
     FROM "Pair" p
     JOIN "User" ua ON ua.id = p."personAId"
     JOIN "User" ub ON ub.id = p."personBId"
     JOIN "MockSession" ms ON ms.id = p."mockSessionId"
     WHERE (p."personAId" = $1 OR p."personBId" = $1)
       AND ms.date = $2::date
     ORDER BY ms.date DESC`,
    [me.id, date]
  );

  // For each pair, also fetch which of the 4 possible scorecards (round 1
  // Card A, round 1 Card B, round 2 Card A, round 2 Card B) already have
  // submittedAt set, so the client can show "already submitted" instead of
  // re-prompting, and can correctly show only the card THIS user is meant
  // to fill for THIS round.
  const pairIds = rows.rows.map(r => r.pair_id);
  let scorecardRows: {
    pairid: string;
    roundnum: number;
    isinterviewer: boolean;
    submittedat: string | null;
  }[] = [];
  if (pairIds.length > 0) {
    const scRes = await pool.query(
      `SELECT "pairId" AS pairId, "roundNum" AS roundNum, "isInterviewer" AS isInterviewer, "submittedAt" AS submittedAt
       FROM "Scorecard"
       WHERE "pairId" = ANY($1::text[])`,
      [pairIds]
    );
    scorecardRows = scRes.rows;
  }

  const pairs = rows.rows.map(r => {
    const isPersonA = r.person_a_id === me.id;
    const counterpart = isPersonA
      ? { id: r.person_b_id, name: r.person_b_name, domain: r.person_b_domain }
      : { id: r.person_a_id, name: r.person_a_name, domain: r.person_a_domain };

    const submittedCards = scorecardRows
      .filter(sc => sc.pairid === r.pair_id)
      .map(sc => ({
        roundNum: sc.roundnum,
        isInterviewer: sc.isinterviewer,
        submitted: sc.submittedat !== null,
      }));

    return {
      id: r.pair_id,
      status: r.status,
      me: { id: me.id, name: me.id === r.person_a_id ? r.person_a_name : r.person_b_name },
      counterpart,
      // Round 1: personA interviews personB. Round 2: roles swap.
      // For each round, tell the client whether THIS user is the interviewer
      // (fills Card A) or interviewee (fills Card B) that round.
      myRoleByRound: {
        1: isPersonA ? "interviewer" : "interviewee",
        2: isPersonA ? "interviewee" : "interviewer",
      },
      submittedCards,
    };
  });

  return NextResponse.json({ pairs });
}
