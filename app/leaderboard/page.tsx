"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, EmptyState, GhostButton, ErrorBanner, scoreBandColor, scoreBandLabel } from "@/components/ui";

type Entry = {
  id: string;
  name: string;
  domain: string;
  roundsAsInterviewee: number;
  roundsAsInterviewer: number;
  avgScore: number | null;
  totalRounds: number;
};

export default function LeaderboardPage() {
  const [view, setView] = useState<"combined" | "interviewee" | "interviewer">("combined");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (v: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/leaderboard?view=${v}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setEntries(data.leaderboard);
    } catch {
      setError("Could not load the leaderboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(view);
  }, [view, load]);

  return (
    <div className="space-y-4">
      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <Card>
        <div className="flex gap-1.5 flex-wrap">
          <GhostButton size="sm" color={view === "combined" ? "green" : "gray"} onClick={() => setView("combined")}>
            Combined
          </GhostButton>
          <GhostButton size="sm" color={view === "interviewee" ? "green" : "gray"} onClick={() => setView("interviewee")}>
            As interviewee
          </GhostButton>
          <GhostButton size="sm" color={view === "interviewer" ? "green" : "gray"} onClick={() => setView("interviewer")}>
            As interviewer
          </GhostButton>
        </div>
      </Card>

      {loading ? (
        <EmptyState title="Loading…" body="Fetching rankings." />
      ) : entries.length === 0 ? (
        <EmptyState
          title="No scores yet"
          body="Once both sides submit scores for a round, rankings will appear here."
        />
      ) : (
        <Card>
          {entries.map((e, i) => (
            <div
              key={e.id}
              className="flex items-center gap-3 py-2.5 border-b border-rule-soft last:border-0"
            >
              <span
                className={`font-[family-name:var(--font-mono)] font-bold text-sm w-6 ${
                  i < 3 ? "text-pen-green" : "text-ink-faint"
                }`}
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="flex-1 min-w-0">
                <div className="font-[family-name:var(--font-display)] font-semibold text-sm truncate">
                  {e.name}
                </div>
                <div className="text-[11px] text-ink-faint">
                  {view === "combined" && `${e.totalRounds} scored rounds`}
                  {view === "interviewee" && `${e.roundsAsInterviewee} rounds as interviewee`}
                  {view === "interviewer" && `${e.roundsAsInterviewer} rounds as interviewer`}
                </div>
              </div>
              {e.avgScore !== null && (
                <div className="text-right shrink-0">
                  <div
                    className="font-[family-name:var(--font-mono)] font-bold text-base"
                    style={{ color: scoreBandColor(e.avgScore) }}
                  >
                    {e.avgScore.toFixed(1)}
                  </div>
                  <div
                    className="font-[family-name:var(--font-display)] text-[10px]"
                    style={{ color: scoreBandColor(e.avgScore) }}
                  >
                    {scoreBandLabel(e.avgScore)}
                  </div>
                </div>
              )}
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
