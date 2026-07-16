import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth-helpers";

// GET /api/leaderboard?view=combined|interviewee|interviewer
// Only counts scorecards where submittedAt IS NOT NULL — a partially filled
// card sitting in the DB (e.g. someone started but didn't finish) never
// contributes to anyone's average. This is the enforcement point for
// "scores go live once both sides submit": we don't need a separate lock
// step because an unsubmitted card simply isn't in these aggregates yet.
export async function GET(req: Request) {
  const result = await requireUser();
  if ("error" in result) return result.error;

  const url = new URL(req.url);
  const view = url.searchParams.get("view") ?? "combined";
  if (!["combined", "interviewee", "interviewer"].includes(view)) {
    return NextResponse.json({ error: "Invalid view." }, { status: 400 });
  }

  // isInterviewer = true rows are Card A (scored AS interviewee, i.e. this
  // is feedback the person RECEIVED while being interviewed).
  // isInterviewer = false rows are Card B (scored AS interviewer).
  const roleFilter =
    view === "interviewee"
      ? `AND sc."isInterviewer" = true`
      : view === "interviewer"
        ? `AND sc."isInterviewer" = false`
        : "";

  const rows = await pool.query(
    `SELECT
       u.id,
       u.name,
       u.domain,
       COUNT(sc.id) FILTER (WHERE sc."isInterviewer" = true) AS rounds_as_interviewee,
       COUNT(sc.id) FILTER (WHERE sc."isInterviewer" = false) AS rounds_as_interviewer,
       ROUND(AVG(sc.total)::numeric, 1) AS avg_score,
       COUNT(sc.id) AS total_rounds
     FROM "User" u
     LEFT JOIN "Scorecard" sc
       ON sc."receivedById" = u.id
       AND sc."submittedAt" IS NOT NULL
       ${roleFilter}
     WHERE u.active = true
     GROUP BY u.id, u.name, u.domain
     HAVING COUNT(sc.id) > 0
     ORDER BY avg_score DESC NULLS LAST`
  );

  return NextResponse.json({
    view,
    leaderboard: rows.rows.map(r => ({
      id: r.id,
      name: r.name,
      domain: r.domain,
      roundsAsInterviewee: Number(r.rounds_as_interviewee),
      roundsAsInterviewer: Number(r.rounds_as_interviewer),
      avgScore: r.avg_score !== null ? Number(r.avg_score) : null,
      totalRounds: Number(r.total_rounds),
    })),
  });
}
