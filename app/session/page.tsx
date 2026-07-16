"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { Card, SectionTitle, EmptyState, PrimaryButton, GhostButton, ErrorBanner } from "@/components/ui";

type Student = {
  id: string;
  name: string;
  domain: string;
};

type Pair = {
  id: string;
  personA: { id: string; name: string; domain: string };
  personB: { id: string; name: string; domain: string };
};

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export default function SessionPage() {
  const { data: authSession, status } = useSession();
  const isAdmin = (authSession?.user as { role?: string } | undefined)?.role === "ADMIN";

  const [students, setStudents] = useState<Student[]>([]);
  const [presentIds, setPresentIds] = useState<Set<string>>(new Set());
  const [domainMode, setDomainMode] = useState<"same" | "cross">("same");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [unmatched, setUnmatched] = useState<Student[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/roster");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setStudents(data.students.filter((s: { role: string }) => s.role !== "ADMIN"));
    } catch {
      setError("Could not load the roster.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const togglePresent = (id: string) => {
    setPresentIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const createSessionAndPair = async () => {
    if (presentIds.size < 2) {
      setError("Mark at least 2 students present before pairing.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const createRes = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: todayStr(),
          domainMode,
          presentUserIds: Array.from(presentIds),
        }),
      });
      const createData = await createRes.json();
      if (!createRes.ok) throw new Error(createData.error);
      setSessionId(createData.sessionId);

      const pairRes = await fetch(`/api/session/${createData.sessionId}/pair`, {
        method: "POST",
      });
      const pairData = await pairRes.json();
      if (!pairRes.ok) throw new Error(pairData.error);
      setPairs(pairData.pairs);
      setUnmatched(pairData.unmatched);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not generate pairs.");
    } finally {
      setBusy(false);
    }
  };

  const clearPairs = async () => {
    if (!sessionId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/session/${sessionId}/pair`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setPairs([]);
      setUnmatched([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not clear pairs.");
    } finally {
      setBusy(false);
    }
  };

  if (status === "loading" || loading) {
    return <EmptyState title="Loading…" body="Fetching roster." />;
  }

  if (!isAdmin) {
    return (
      <EmptyState
        title="Admin access required"
        body="Only your coordinator can run sessions and generate pairs."
      />
    );
  }

  if (students.length === 0) {
    return (
      <EmptyState
        title="No roster yet"
        body="Add students in the Roster tab first, then come back to mark attendance and pair for today."
      />
    );
  }

  return (
    <div className="space-y-4">
      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <Card>
        <div className="flex items-center justify-between mb-3">
          <SectionTitle>
            Attendance —{" "}
            {new Date().toLocaleDateString("en-IN", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </SectionTitle>
          <span className="font-[family-name:var(--font-mono)] text-sm text-ink-soft">
            {presentIds.size} / {students.length}
          </span>
        </div>
        <div className="flex gap-2 mb-3">
          <GhostButton size="sm" onClick={() => setPresentIds(new Set(students.map(s => s.id)))}>
            Mark all present
          </GhostButton>
          <GhostButton size="sm" color="gray" onClick={() => setPresentIds(new Set())}>
            Clear all
          </GhostButton>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-64 overflow-y-auto">
          {students
            .slice()
            .sort((a, b) => a.name.localeCompare(b.name))
            .map(s => {
              const present = presentIds.has(s.id);
              return (
                <button
                  key={s.id}
                  onClick={() => togglePresent(s.id)}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded border text-left text-sm truncate ${
                    present
                      ? "border-pen-green bg-pen-green-bg"
                      : "border-border bg-paper-white"
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-sm border shrink-0 ${
                      present ? "bg-pen-green border-pen-green" : "border-border-soft"
                    }`}
                  />
                  <span className="truncate">{s.name}</span>
                </button>
              );
            })}
        </div>
      </Card>

      <Card>
        <SectionTitle>Pairing mode</SectionTitle>
        <div className="flex gap-4 mb-2">
          <label className="flex items-center gap-1.5 text-sm">
            <input
              type="radio"
              checked={domainMode === "same"}
              onChange={() => setDomainMode("same")}
            />
            Same domain where possible
          </label>
          <label className="flex items-center gap-1.5 text-sm">
            <input
              type="radio"
              checked={domainMode === "cross"}
              onChange={() => setDomainMode("cross")}
            />
            Generic / any domain
          </label>
        </div>
        <p className="text-xs text-ink-faint">
          A pair that has already happened before will never be repeated, across all past sessions.
        </p>
      </Card>

      <PrimaryButton onClick={createSessionAndPair} disabled={busy || presentIds.size < 2} wide>
        {busy ? "Pairing…" : "Generate pairs for today"}
      </PrimaryButton>

      {pairs.length > 0 && (
        <Card>
          <div className="flex items-center justify-between mb-3">
            <SectionTitle>Today's pairs ({pairs.length})</SectionTitle>
            <GhostButton size="sm" color="rust" onClick={clearPairs}>
              Clear pairs
            </GhostButton>
          </div>
          {pairs.map((p, i) => (
            <div
              key={p.id}
              className="flex items-center justify-between py-2.5 border-b border-rule-soft last:border-0"
            >
              <span className="font-[family-name:var(--font-mono)] text-xs text-ink-faint w-6">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="flex-1 text-sm">
                {p.personA.name} <span className="text-ink-faint">⇄</span> {p.personB.name}
              </span>
              <span className="font-[family-name:var(--font-display)] text-xs bg-pen-green-bg text-pen-green px-2 py-0.5 rounded-full">
                {p.personA.domain === p.personB.domain ? p.personA.domain : "Cross-domain"}
              </span>
            </div>
          ))}
          {unmatched.length > 0 && (
            <div className="mt-3 p-3 bg-pen-rust-bg border border-pen-rust-border rounded text-sm text-pen-rust-deep">
              <strong>Needs manual pairing:</strong>{" "}
              {unmatched.map(s => s.name).join(", ")}. Every remaining combination among them would repeat a
              past pair — pair them by hand for this session if needed.
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
