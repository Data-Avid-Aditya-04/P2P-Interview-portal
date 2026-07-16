import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth-helpers";

// GET /api/analytics/:userId
// Any signed-in user can view analytics for any OTHER active user — this is
// a deliberate product choice (matches the original leaderboard/analytics
// visibility from the cohort's existing paper-based process, where everyone
// already sees everyone's scores on shared sheets). If SSB later wants
// per-student privacy, this is the single check to add: `if (me.id !== userId
// && me.role !== 'ADMIN') return 403`.
export async function GET(
  req: Request,
  { params }: { params: Promise<{ userId: string }> }
) {
  const result = await requireUser();
  if ("error" in result) return result.error;
  const { userId } = await params;

  const userRow = await pool.query(
    `SELECT id, name, domain FROM "User" WHERE id = $1 AND active = true`,
    [userId]
  );
  if (userRow.rows.length === 0) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }

  const trend = await pool.query(
    `SELECT
       sc.id,
       sc."roundNum",
       sc."isInterviewer",
       sc.total,
       sc."topStrength",
       sc."oneToImprove",
       sc."submittedAt",
       ms.date AS session_date,
       p.id AS pair_id
     FROM "Scorecard" sc
     JOIN "Pair" p ON p.id = sc."pairId"
     JOIN "MockSession" ms ON ms.id = p."mockSessionId"
     WHERE sc."receivedById" = $1 AND sc."submittedAt" IS NOT NULL
     ORDER BY ms.date ASC, sc."roundNum" ASC`,
    [userId]
  );

  const attendanceRow = await pool.query(
    `SELECT
       COUNT(*) FILTER (WHERE present = true) AS present_count,
       COUNT(*) AS total_sessions
     FROM "Attendance"
     WHERE "userId" = $1`,
    [userId]
  );

  return NextResponse.json({
    student: userRow.rows[0],
    attendance: {
      present: Number(attendanceRow.rows[0].present_count),
      total: Number(attendanceRow.rows[0].total_sessions),
    },
    scoreTrend: trend.rows.map(r => ({
      sessionDate: r.session_date,
      roundNum: r.roundNum,
      role: r.isInterviewer ? "interviewee" : "interviewer",
      total: r.total,
      topStrength: r.topStrength,
      oneToImprove: r.oneToImprove,
    })),
  });
}
