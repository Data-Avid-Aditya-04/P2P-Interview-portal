"use client";

import { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Card, SectionTitle, EmptyState, PrimaryButton, GhostButton, ErrorBanner, scoreBandColor, scoreBandLabel } from "@/components/ui";

const CARD_A_DIMENSIONS = [
  { key: "structure", label: "Structure", desc: "Answers are organised (STAR), easy to follow, right length" },
  { key: "evidence", label: "Evidence", desc: "Concrete examples, quantified results, real depth" },
  { key: "relevance", label: "Relevance", desc: "Actually answers the question asked and stays focused" },
  { key: "presence", label: "Presence", desc: "Confident, composed, clear voice, steady body language" },
  { key: "authenticity", label: "Authenticity", desc: "Honest about growth areas, answers sound uniquely theirs" },
  { key: "motivation", label: "Motivation", desc: "Curiosity, sharp questions back, clear reason for the role" },
  { key: "problemSolving", label: "Problem solving", desc: "Case round: structures first, assumes out loud, clean maths, sanity checks" },
] as const;

const CARD_B_DIMENSIONS = [
  { key: "questions", label: "Questions", desc: "Well chosen mix, open ended, not leading or softball" },
  { key: "probing", label: "Probing", desc: "Follows up on answers, digs for specifics and results" },
  { key: "listening", label: "Listening", desc: "Does not interrupt, lets silence sit, builds on what was said" },
  { key: "tone", label: "Tone", desc: "Warm but neutral, puts the candidate at ease, respectful" },
  { key: "pacing", label: "Pacing", desc: "Covers all seven questions and the case, manages the clock" },
  { key: "caseHandling", label: "Case handling", desc: "Sets the case up cleanly, then stays quiet. Does not feed the answer" },
  { key: "feedback", label: "Feedback", desc: "Cites specific moments, not vibes. One strength, one fix, both usable" },
] as const;

type PairInfo = {
  id: string;
  status: string;
  me: { id: string; name: string };
  counterpart: { id: string; name: string; domain: string };
  myRoleByRound: { 1: "interviewer" | "interviewee"; 2: "interviewer" | "interviewee" };
  submittedCards: { roundNum: number; isInterviewer: boolean; submitted: boolean }[];
};

function DimensionSlider({
  dim,
  value,
  onChange,
  disabled,
}: {
  dim: { key: string; label: string; desc: string };
  value: number | undefined;
  onChange: (v: number) => void;
  disabled: boolean;
}) {
  return (
    <div className="py-3.5 border-b border-rule last:border-0">
      <div className="flex justify-between items-baseline mb-1">
        <span className="font-[family-name:var(--font-display)] font-semibold text-sm">{dim.label}</span>
        <span
          className={`font-[family-name:var(--font-mono)] font-bold text-base w-5 text-right ${
            value ? "text-pen-green" : "text-border-soft"
          }`}
        >
          {value || "–"}
        </span>
      </div>
      <div className="text-xs text-ink-soft mb-2">{dim.desc}</div>
      <div className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map(n => (
          <button
            key={n}
            disabled={disabled}
            onClick={() => onChange(n)}
            aria-pressed={value === n}
            className={`flex-1 h-9 rounded font-[family-name:var(--font-mono)] font-bold text-sm border-[1.5px] transition-colors ${
              value === n
                ? "bg-pen-green border-pen-green text-paper"
                : "bg-paper-white border-border text-ink-soft"
            } ${disabled ? "opacity-50 cursor-default" : "cursor-pointer"}`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

function ScoreContent() {
  const searchParams = useSearchParams();
  const preselectPairId = searchParams.get("pairId");

  const [pairs, setPairs] = useState<PairInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPairId, setSelectedPairId] = useState<string>("");
  const [roundNum, setRoundNum] = useState<1 | 2>(1);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [topStrength, setTopStrength] = useState("");
  const [oneToImprove, setOneToImprove] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadPairs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/my-pairs");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setPairs(data.pairs);
      if (preselectPairId && data.pairs.some((p: PairInfo) => p.id === preselectPairId)) {
        setSelectedPairId(preselectPairId);
      } else if (data.pairs.length > 0 && !selectedPairId) {
        setSelectedPairId(data.pairs[0].id);
      }
    } catch {
      setError("Could not load today's pairs.");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectPairId]);

  useEffect(() => {
    loadPairs();
  }, [loadPairs]);

  const selectedPair = pairs.find(p => p.id === selectedPairId);
  const myRole = selectedPair?.myRoleByRound[roundNum];
  const isInterviewer = myRole === "interviewer";
  const dimensions = isInterviewer ? CARD_A_DIMENSIONS : CARD_B_DIMENSIONS;

  const myCardSubmitted = selectedPair?.submittedCards.some(
    c => c.roundNum === roundNum && c.isInterviewer === isInterviewer && c.submitted
  );
  const counterpartCardSubmitted = selectedPair?.submittedCards.some(
    c => c.roundNum === roundNum && c.isInterviewer !== isInterviewer && c.submitted
  );

  // Reset the form whenever the selected pair or round changes, so stale
  // scores from a previous card don't leak into the next one.
  useEffect(() => {
    setScores({});
    setTopStrength("");
    setOneToImprove("");
  }, [selectedPairId, roundNum]);

  const allFilled = dimensions.every(d => scores[d.key]);
  const total = dimensions.reduce((sum, d) => sum + (scores[d.key] || 0), 0);

  const submit = async () => {
    if (!selectedPair) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/scorecard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pairId: selectedPair.id,
          roundNum,
          isInterviewer,
          scores,
          topStrength: topStrength || undefined,
          oneToImprove: oneToImprove || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await loadPairs();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save scores.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <EmptyState title="Loading…" body="Fetching today's pairs." />;

  if (pairs.length === 0) {
    return (
      <EmptyState
        title="No pairs today"
        body="You haven't been paired for a mock interview today yet. Check with your coordinator."
      />
    );
  }

  return (
    <div className="space-y-4">
      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <Card>
        <SectionTitle>Select pair and round</SectionTitle>
        <select
          value={selectedPairId}
          onChange={e => setSelectedPairId(e.target.value)}
          className="w-full rounded border border-border bg-paper-white px-3 py-2 text-sm mb-3"
        >
          {pairs.map(p => (
            <option key={p.id} value={p.id}>
              You ⇄ {p.counterpart.name}
            </option>
          ))}
        </select>
        <div className="flex gap-2 items-center flex-wrap">
          <span className="font-[family-name:var(--font-display)] text-sm font-semibold">Round</span>
          <GhostButton size="sm" color={roundNum === 1 ? "green" : "gray"} onClick={() => setRoundNum(1)}>
            1 · You are {selectedPair?.myRoleByRound[1]}
          </GhostButton>
          <GhostButton size="sm" color={roundNum === 2 ? "green" : "gray"} onClick={() => setRoundNum(2)}>
            2 · You are {selectedPair?.myRoleByRound[2]}
          </GhostButton>
        </div>
      </Card>

      {selectedPair && (
        <>
          <Card>
            <div className="flex justify-between items-start mb-1">
              <div>
                <SectionTitle>
                  {isInterviewer ? "Card A" : "Card B"} — scoring {selectedPair.counterpart.name}
                </SectionTitle>
                <p className="text-xs text-ink-faint -mt-2 mb-3">
                  {isInterviewer
                    ? "You are the interviewer this round — score their interview performance."
                    : "You are the interviewee this round — score how well they interviewed you."}
                </p>
              </div>
            </div>

            {myCardSubmitted ? (
              <div className="text-center py-6">
                <div
                  className="font-[family-name:var(--font-mono)] font-bold text-3xl mb-1"
                  style={{ color: scoreBandColor(total) }}
                >
                  Submitted
                </div>
                <p className="text-sm text-ink-soft">
                  {counterpartCardSubmitted
                    ? "Both sides have submitted — this round is now live on the leaderboard."
                    : `Waiting on ${selectedPair.counterpart.name} to submit their card for this round.`}
                </p>
              </div>
            ) : (
              <>
                {dimensions.map(d => (
                  <DimensionSlider
                    key={d.key}
                    dim={d}
                    value={scores[d.key]}
                    onChange={v => setScores(prev => ({ ...prev, [d.key]: v }))}
                    disabled={submitting}
                  />
                ))}
                <div className="mt-3 space-y-2">
                  <input
                    value={topStrength}
                    onChange={e => setTopStrength(e.target.value)}
                    placeholder="Top strength"
                    className="w-full rounded border border-border bg-paper-white px-3 py-2 text-sm"
                  />
                  <input
                    value={oneToImprove}
                    onChange={e => setOneToImprove(e.target.value)}
                    placeholder="One thing to improve"
                    className="w-full rounded border border-border bg-paper-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex items-center justify-between mt-4">
                  <span
                    className="font-[family-name:var(--font-mono)] font-bold text-lg"
                    style={{ color: scoreBandColor(total) }}
                  >
                    {total} / 35 — {scoreBandLabel(total)}
                  </span>
                </div>
              </>
            )}
          </Card>

          {!myCardSubmitted && (
            <PrimaryButton onClick={submit} disabled={!allFilled || submitting} wide>
              {submitting ? "Saving…" : "Submit scores"}
            </PrimaryButton>
          )}
        </>
      )}
    </div>
  );
}

export default function ScorePage() {
  return (
    <Suspense fallback={<EmptyState title="Loading…" body="Fetching today's pairs." />}>
      <ScoreContent />
    </Suspense>
  );
}
