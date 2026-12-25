/** One decision a replay made about one stock on one session. `qualified` means it passed the formula's own requirements. */
export interface Decision { ticker: string; date: string; qualified: boolean; bought: boolean; reason: string }
export type Observe = (decision: Decision) => void;

export interface DelayedPurchase { ticker: string; firstQualified: string; bought: string; waitSessions: number; qualifications: number; heldBackBy: Record<string, number> }
export interface NeverPurchased { ticker: string; qualifications: number; first: string; last: string; heldBackBy: Record<string, number> }

function byTicker(decisions: Iterable<Decision>): Map<string, Decision[]> {
  const map = new Map<string, Decision[]>();
  for (const d of decisions) { if (!d.qualified) continue; const list = map.get(d.ticker) ?? []; list.push(d); map.set(d.ticker, list); }
  for (const list of map.values()) list.sort((a, b) => a.date.localeCompare(b.date));
  return map;
}
const count = (into: Record<string, number>, reason: string) => { into[reason] = (into[reason] ?? 0) + 1; };

/**
 * Audit one: stocks that kept qualifying for a long time before they were finally bought.
 * A run of qualifying days stays one run while the gaps between them are at most `maxGapSessions`.
 */
export function delayedPurchases(decisions: Iterable<Decision>, sessions: readonly string[], minWaitSessions = 21, maxGapSessions = 5): DelayedPurchase[] {
  const index = new Map(sessions.map((d, i) => [d, i]));
  const at = (date: string) => { const i = index.get(date); if (i === undefined) throw new Error(`Decision date ${date} is not a known session`); return i; };
  const out: DelayedPurchase[] = [];
  for (const [ticker, list] of byTicker(decisions)) {
    let first: Decision | null = null, previous = -1, qualifications = 0, heldBackBy: Record<string, number> = {};
    for (const d of list) {
      const i = at(d.date);
      if (!first || i - previous > maxGapSessions) { first = d; qualifications = 0; heldBackBy = {}; }
      qualifications++; previous = i;
      if (!d.bought) { count(heldBackBy, d.reason); continue; }
      const waitSessions = i - at(first.date);
      if (waitSessions >= minWaitSessions) out.push({ ticker, firstQualified: first.date, bought: d.date, waitSessions, qualifications, heldBackBy });
      first = null;
    }
  }
  return out.sort((a, b) => b.waitSessions - a.waitSessions || a.ticker.localeCompare(b.ticker));
}

/** Audit two: stocks that qualified again and again and were never bought at all. */
export function neverPurchased(decisions: Iterable<Decision>, minQualifications = 3): NeverPurchased[] {
  const out: NeverPurchased[] = [];
  for (const [ticker, list] of byTicker(decisions)) {
    if (list.length < minQualifications || list.some((d) => d.bought)) continue;
    const heldBackBy: Record<string, number> = {};
    for (const d of list) count(heldBackBy, d.reason);
    out.push({ ticker, qualifications: list.length, first: list[0]!.date, last: list.at(-1)!.date, heldBackBy });
  }
  return out.sort((a, b) => b.qualifications - a.qualifications || a.ticker.localeCompare(b.ticker));
}
