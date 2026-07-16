"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { Card, SectionTitle, EmptyState, ErrorBanner, scoreBandColor } from "@/components/ui";

type Student = { id: string; name: string; domain: string };
type ScoreTrendEntry = {
  sessionDate: string;
  roundNum: number;
  role: "interviewee" | "interviewer";
  total: number;
  topStrength: string | null;
  oneToImprove: string | null;
};

export default function AnalyticsPage() {
  const { data: authSession } = useSession();
  const myId = (authSession?.user as { id?: string } | undefined)?.id;

  const [students, setStudents] = useState<Student[]>([]);
  const [studentId, setStudentId] = useState<string>("");
  const [trend, setTrend] = useState<ScoreTrendEntry[]>([]);
  const [attendance, setAttendance] = useState<{ present: number; total: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStudents = useCallback(async () => {
    try {
      const res = await fetch("/api/roster");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setStudents(data.students);
      if (myId) setStudentId(myId);
      else if (data.students.length > 0) setStudentId(data.students[0].id);
    } catch {
      setError("Could not load the roster.");
    }
  }, [myId]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  useEffect(() => {
    if (!studentId) return;
    setLoading(true);
    (async () => {
      try {
        const res = await fetch(`/api/analytics/${studentId}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setTrend(data.scoreTrend);
        setAttendance(data.attendance);
      } catch {
        setError("Could not load analytics for this student.");
      } finally {
        setLoading(false);
      }
    })();
  }, [studentId]);

  return (
    <div className="space-y-4">
      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <Card>
        <select
          value={studentId}
          onChange={e => setStudentId(e.target.value)}
          className="w-full rounded border border-border bg-paper-white px-3 py-2 text-sm"
        >
          {students
            .slice()
            .sort((a, b) => a.name.localeCompare(b.name))
            .map(s => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.id === myId ? " (you)" : ""}
              </option>
            ))}
        </select>
      </Card>

      {loading ? (
        <EmptyState title="Loading…" body="Fetching analytics." />
      ) : (
        <>
          {attendance && (
            <Card>
              <SectionTitle>Attendance</SectionTitle>
              <div className="font-[family-name:var(--font-mono)] font-bold text-2xl text-pen-green">
                {attendance.present} / {attendance.total}
              </div>
              <div className="text-xs text-ink-faint">sessions attended</div>
            </Card>
          )}

          <Card>
            <SectionTitle>Score trend</SectionTitle>
            {trend.length === 0 ? (
              <EmptyState
                title="No scored rounds yet"
                body="This student hasn't been scored in any round yet."
              />
            ) : (
              <div className="space-y-2.5">
                {trend.map((e, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2.5 pb-2 border-b border-rule-soft last:border-0"
                  >
                    <span className="font-[family-name:var(--font-mono)] text-[11px] text-ink-faint w-[78px] shrink-0">
                      {new Date(e.sessionDate).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                      })}
                    </span>
                    <span
                      className={`font-[family-name:var(--font-display)] text-[11px] px-1.5 py-0.5 rounded-full shrink-0 ${
                        e.role === "interviewee"
                          ? "bg-pen-green-bg text-pen-green"
                          : "bg-pen-rust-bg text-pen-rust"
                      }`}
                    >
                      {e.role === "interviewee" ? "Interviewee" : "Interviewer"}
                    </span>
                    <span className="flex-1" />
                    <span
                      className="font-[family-name:var(--font-mono)] font-bold shrink-0"
                      style={{ color: scoreBandColor(e.total) }}
                    >
                      {e.total} / 35
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
