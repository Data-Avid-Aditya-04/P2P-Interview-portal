"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { Card, SectionTitle, EmptyState, PrimaryButton, GhostButton, ErrorBanner } from "@/components/ui";

const DOMAIN_LABELS: Record<string, string> = {
  MARKETING: "Marketing",
  FOUNDERS_OFFICE: "Founder's office",
  PRODUCT: "Product",
  SALES: "Sales",
  CONSULTING: "Consulting",
  GENERIC: "Generic",
};
const DOMAINS = Object.keys(DOMAIN_LABELS);

type Student = {
  id: string;
  email: string;
  name: string;
  domain: string;
  role: string;
};

export default function RosterPage() {
  const { data: session, status } = useSession();
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [domain, setDomain] = useState("GENERIC");
  const [bulkText, setBulkText] = useState("");
  const [busy, setBusy] = useState(false);

  const loadRoster = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/roster");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setStudents(data.students);
    } catch (e) {
      setError("Could not load the roster. Please refresh.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  const isAdmin = (session?.user as { role?: string } | undefined)?.role === "ADMIN";

  const addStudent = async () => {
    if (!name.trim() || !email.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/roster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), domain }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setName("");
      setEmail("");
      await loadRoster();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add student.");
    } finally {
      setBusy(false);
    }
  };

  const addBulk = async () => {
    const lines = bulkText.split("\n").map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) return;
    const parsedStudents = lines
      .map(line => {
        const [n, e, d] = line.split(",").map(x => x?.trim());
        if (!n || !e) return null;
        return {
          name: n,
          email: e,
          domain: d && DOMAINS.includes(d.toUpperCase().replace(/\s+/g, "_")) ? d.toUpperCase().replace(/\s+/g, "_") : "GENERIC",
        };
      })
      .filter((s): s is { name: string; email: string; domain: string } => s !== null);

    if (parsedStudents.length === 0) {
      setError("No valid rows found. Each line needs at least: Name, email@scaler.com");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/roster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ students: parsedStudents }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setBulkText("");
      await loadRoster();
      if (data.skipped?.length > 0) {
        setError(`${data.added.length} added. Skipped: ${data.skipped.join("; ")}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add students.");
    } finally {
      setBusy(false);
    }
  };

  if (status === "loading" || loading) {
    return <EmptyState title="Loading…" body="Fetching the roster." />;
  }

  if (!isAdmin) {
    return (
      <EmptyState
        title="Admin access required"
        body="Only your coordinator can manage the roster. If you think this is a mistake, contact them."
      />
    );
  }

  return (
    <div className="space-y-4">
      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <Card>
        <SectionTitle>Add one student</SectionTitle>
        <div className="flex flex-wrap gap-2">
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Full name"
            className="flex-1 min-w-[140px] rounded border border-border bg-paper-white px-3 py-2 text-sm"
          />
          <input
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="name@scaler.com"
            className="flex-1 min-w-[160px] rounded border border-border bg-paper-white px-3 py-2 text-sm"
          />
          <select
            value={domain}
            onChange={e => setDomain(e.target.value)}
            className="rounded border border-border bg-paper-white px-3 py-2 text-sm"
          >
            {DOMAINS.map(d => (
              <option key={d} value={d}>
                {DOMAIN_LABELS[d]}
              </option>
            ))}
          </select>
          <PrimaryButton onClick={addStudent} disabled={busy}>
            Add
          </PrimaryButton>
        </div>
      </Card>

      <Card>
        <SectionTitle>Bulk add</SectionTitle>
        <p className="text-xs text-ink-soft mb-2">
          One student per line: <code className="font-[family-name:var(--font-mono)]">Name, email@scaler.com, Domain</code>. Domain is optional and defaults to Generic.
        </p>
        <textarea
          value={bulkText}
          onChange={e => setBulkText(e.target.value)}
          rows={4}
          placeholder={"Aditya Geda, aditya@scaler.com, Product\nRishi Sharma, rishi@scaler.com, Founders Office"}
          className="w-full rounded border border-border bg-paper-white px-3 py-2 text-sm mb-2 font-[family-name:var(--font-mono)] resize-y"
        />
        <PrimaryButton onClick={addBulk} disabled={busy}>
          Add list
        </PrimaryButton>
      </Card>

      <Card>
        <SectionTitle>Roster ({students.length})</SectionTitle>
        {students.length === 0 ? (
          <EmptyState title="No students yet" body="Add students above." />
        ) : (
          <div>
            {students.map(s => (
              <div
                key={s.id}
                className="flex items-center gap-3 py-2.5 border-b border-rule-soft last:border-0"
              >
                <div className="flex-1 min-w-0">
                  <div className="text-sm truncate">{s.name}</div>
                  <div className="text-xs text-ink-faint truncate">{s.email}</div>
                </div>
                <span className="font-[family-name:var(--font-display)] text-xs bg-pen-green-bg text-pen-green px-2 py-0.5 rounded-full whitespace-nowrap">
                  {DOMAIN_LABELS[s.domain] ?? s.domain}
                </span>
                {s.role === "ADMIN" && (
                  <span className="font-[family-name:var(--font-display)] text-xs bg-pen-rust-bg text-pen-rust px-2 py-0.5 rounded-full">
                    Admin
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
