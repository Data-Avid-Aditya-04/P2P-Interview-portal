// Pure pairing logic — no database, no I/O. Takes the present students and the
// set of pairs that have EVER happened (across all history, per product decision),
// and returns new pairs for today plus anyone who couldn't be matched.
//
// Rules, in priority order:
//   1. HARD: never repeat a pair that exists in `existingPairKeys`.
//   2. SOFT: if domainMode === 'same', prefer pairing within the same domain;
//      only cross domains to place students who'd otherwise be left over.
//   3. Random within whatever satisfies the above, so pairing isn't predictable
//      or gameable.
//
// If someone cannot be paired without repeating, they are returned in
// `unmatched` rather than silently forced into a repeat — this is a product
// decision (see conversation), not a limitation to hide.

export type PairingStudent = {
  id: string;
  name: string;
  domain: string;
};

export type ProposedPair = {
  personA: PairingStudent;
  personB: PairingStudent;
};

export type PairingResult = {
  pairs: ProposedPair[];
  unmatched: PairingStudent[];
};

export function pairKey(idA: string, idB: string): string {
  return [idA, idB].sort().join("::");
}

// Deterministic-shuffle-free random pairing. Accepts an injectable RNG so
// tests can assert on specific outcomes without flakiness.
export function buildPairs(
  presentStudents: PairingStudent[],
  domainMode: "same" | "cross",
  existingPairKeys: ReadonlySet<string>,
  rng: () => number = Math.random
): PairingResult {
  const pool = [...presentStudents];

  // Fisher-Yates shuffle using the injectable RNG
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const remaining: (PairingStudent | null)[] = [...pool];
  const pairs: ProposedPair[] = [];

  function tryMatch(preferSameDomain: boolean) {
    for (let i = 0; i < remaining.length; i++) {
      const a = remaining[i];
      if (!a) continue;
      for (let j = i + 1; j < remaining.length; j++) {
        const b = remaining[j];
        if (!b) continue;
        if (preferSameDomain && a.domain !== b.domain) continue;
        const key = pairKey(a.id, b.id);
        if (existingPairKeys.has(key)) continue;
        pairs.push({ personA: a, personB: b });
        remaining[i] = null;
        remaining[j] = null;
        break;
      }
    }
  }

  if (domainMode === "same") {
    tryMatch(true); // pass 1: same-domain, no repeats
    tryMatch(false); // pass 2: fill leftovers cross-domain, still no repeats
  } else {
    tryMatch(false);
  }

  const unmatched = remaining.filter((s): s is PairingStudent => s !== null);

  return { pairs, unmatched };
}
