import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { pool } from "@/lib/db";
import { Card, SectionTitle, EmptyState } from "@/components/ui";
import Link from "next/link";

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const userId = (session.user as { id: string }).id;
  const isAdmin = (session.user as { role?: string }).role === "ADMIN";

  const todayPairs = await pool.query(
    `SELECT
       p.id,
       ua.name AS person_a_name,
       ub.name AS person_b_name,
       ua.id AS person_a_id,
       ub.id AS person_b_id,
       p.status,
       ms.date
     FROM "Pair" p
     JOIN "User" ua ON ua.id = p."personAId"
     JOIN "User" ub ON ub.id = p."personBId"
     JOIN "MockSession" ms ON ms.id = p."mockSessionId"
     WHERE (p."personAId" = $1 OR p."personBId" = $1)
       AND ms.date = CURRENT_DATE
     ORDER BY ms.date DESC`,
    [userId]
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-[family-name:var(--font-display)] font-bold text-xl mb-1">
          Welcome, {session.user.name?.split(" ")[0]}
        </h1>
        <p className="text-ink-soft text-sm">
          {new Date().toLocaleDateString("en-IN", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </p>
      </div>

      <Card>
        <SectionTitle>Today's pairing</SectionTitle>
        {todayPairs.rows.length === 0 ? (
          <EmptyState
            title="No pairing yet today"
            body={
              isAdmin
                ? "Go to Sessions to mark attendance and generate today's pairs."
                : "Your coordinator hasn't generated pairs yet today. Check back shortly."
            }
          />
        ) : (
          <div className="space-y-2">
            {todayPairs.rows.map(p => (
              <div
                key={p.id}
                className="flex items-center justify-between border-b border-rule-soft pb-2.5 last:border-0 last:pb-0"
              >
                <span className="text-sm">
                  {p.person_a_name} <span className="text-ink-faint">⇄</span> {p.person_b_name}
                </span>
                <Link
                  href={`/score?pairId=${p.id}`}
                  className="font-[family-name:var(--font-display)] text-xs font-semibold text-pen-green hover:underline"
                >
                  Score this pair →
                </Link>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Link href="/leaderboard">
          <Card className="hover:border-pen-green transition-colors h-full">
            <div className="font-[family-name:var(--font-display)] font-bold text-sm mb-1">
              Leaderboard
            </div>
            <div className="text-xs text-ink-faint">See how the cohort ranks</div>
          </Card>
        </Link>
        <Link href="/analytics">
          <Card className="hover:border-pen-green transition-colors h-full">
            <div className="font-[family-name:var(--font-display)] font-bold text-sm mb-1">
              Your analytics
            </div>
            <div className="text-xs text-ink-faint">Score trend and attendance</div>
          </Card>
        </Link>
      </div>

      {isAdmin && (
        <Card>
          <SectionTitle>Coordinator tools</SectionTitle>
          <div className="flex gap-2 flex-wrap">
            <Link
              href="/roster"
              className="font-[family-name:var(--font-display)] text-sm font-semibold text-pen-green hover:underline"
            >
              Manage roster
            </Link>
            <span className="text-ink-faint">·</span>
            <Link
              href="/session"
              className="font-[family-name:var(--font-display)] text-sm font-semibold text-pen-green hover:underline"
            >
              Run today's session
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
}
