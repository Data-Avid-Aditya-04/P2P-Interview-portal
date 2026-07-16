import { describe, it, expect } from "vitest";
import { buildPairs, pairKey } from "./pairing";
import type { PairingStudent } from "./pairing";

function student(id: string, name: string, domain: string): PairingStudent {
  return { id, name, domain };
}

// Deterministic RNG for reproducible test assertions
function seq(values: number[]) {
  let i = 0;
  return () => values[i++ % values.length];
}

describe("pairKey", () => {
  it("is order-independent", () => {
    expect(pairKey("a", "b")).toBe(pairKey("b", "a"));
  });
});

describe("buildPairs — hard no-repeat rule", () => {
  it("never proposes a pair that already exists in history", () => {
    const students = [
      student("1", "Aditya", "Product"),
      student("2", "Rishi", "Product"),
      student("3", "Simran", "Product"),
      student("4", "Devraj", "Product"),
    ];
    const history = new Set([pairKey("1", "2")]);
    // Run many times with real randomness — the constraint must hold every time,
    // not just on a lucky seed.
    for (let trial = 0; trial < 200; trial++) {
      const { pairs } = buildPairs(students, "cross", history);
      for (const p of pairs) {
        expect(history.has(pairKey(p.personA.id, p.personB.id))).toBe(false);
      }
    }
  });

  it("flags unmatched students instead of forcing a repeat when every combination is exhausted", () => {
    // Only two students, already paired before — there is no valid new pair.
    const students = [student("1", "Aditya", "Product"), student("2", "Rishi", "Product")];
    const history = new Set([pairKey("1", "2")]);
    const { pairs, unmatched } = buildPairs(students, "cross", history);
    expect(pairs.length).toBe(0);
    expect(unmatched.map(s => s.id).sort()).toEqual(["1", "2"]);
  });

  it("pairs everyone when nobody has a conflicting history", () => {
    const students = [
      student("1", "A", "Product"),
      student("2", "B", "Product"),
      student("3", "C", "Sales"),
      student("4", "D", "Sales"),
    ];
    const { pairs, unmatched } = buildPairs(students, "cross", new Set());
    expect(pairs.length).toBe(2);
    expect(unmatched.length).toBe(0);
  });

  it("leaves one student unmatched with an odd headcount rather than double-pairing anyone", () => {
    const students = [
      student("1", "A", "Product"),
      student("2", "B", "Product"),
      student("3", "C", "Product"),
    ];
    const { pairs, unmatched } = buildPairs(students, "cross", new Set());
    expect(pairs.length).toBe(1);
    expect(unmatched.length).toBe(1);
    // Every student appears in at most one pair
    const paired = pairs.flatMap(p => [p.personA.id, p.personB.id]);
    expect(new Set(paired).size).toBe(paired.length);
  });
});

describe("buildPairs — domain preference is soft, not hard", () => {
  it("prefers same-domain pairs when domainMode is 'same'", () => {
    const students = [
      student("1", "A", "Product"),
      student("2", "B", "Product"),
      student("3", "C", "Sales"),
      student("4", "D", "Sales"),
    ];
    for (let trial = 0; trial < 100; trial++) {
      const { pairs } = buildPairs(students, "same", new Set());
      for (const p of pairs) {
        expect(p.personA.domain).toBe(p.personB.domain);
      }
    }
  });

  it("falls back to cross-domain to avoid leaving students unmatched, when same-domain is exhausted by history", () => {
    // Product pair already happened. If domain matching were a HARD rule,
    // both would be stuck unmatched forever despite Sales students being free
    // to cross-pair with. This test proves the soft-fallback behavior.
    const students = [
      student("1", "A", "Product"),
      student("2", "B", "Product"),
      student("3", "C", "Sales"),
    ];
    const history = new Set([pairKey("1", "2")]);
    const { pairs, unmatched } = buildPairs(students, "same", history);
    // Expect A or B to end up cross-paired with C, not stuck unmatched
    expect(pairs.length).toBe(1);
    expect(unmatched.length).toBe(1);
    const pairedIds = [pairs[0].personA.id, pairs[0].personB.id];
    expect(pairedIds).toContain("3"); // C (Sales) must be in the one pair formed
  });

  it("never proposes a same-domain pair when domainMode is 'cross', beyond incidental matches", () => {
    // 'cross' just means "don't require same domain" — it can still coincidentally
    // pair two same-domain people. This test just confirms it doesn't crash and
    // pairs everyone when no history blocks it.
    const students = [
      student("1", "A", "Product"),
      student("2", "B", "Sales"),
      student("3", "C", "Consulting"),
      student("4", "D", "Marketing"),
    ];
    const { pairs, unmatched } = buildPairs(students, "cross", new Set());
    expect(pairs.length).toBe(2);
    expect(unmatched.length).toBe(0);
  });
});

describe("buildPairs — no student is ever double-booked", () => {
  it("across many random trials with a larger cohort, every pair partitions the group cleanly", () => {
    const students = Array.from({ length: 21 }, (_, i) =>
      student(String(i), `Student${i}`, i % 2 === 0 ? "Product" : "Sales")
    ); // odd count on purpose
    for (let trial = 0; trial < 50; trial++) {
      const { pairs, unmatched } = buildPairs(students, "same", new Set());
      const seen = new Set<string>();
      for (const p of pairs) {
        expect(seen.has(p.personA.id)).toBe(false);
        expect(seen.has(p.personB.id)).toBe(false);
        seen.add(p.personA.id);
        seen.add(p.personB.id);
      }
      for (const u of unmatched) {
        expect(seen.has(u.id)).toBe(false);
      }
      // Every student is in exactly one bucket: paired or unmatched
      expect(seen.size + unmatched.length).toBe(students.length);
    }
  });
});
