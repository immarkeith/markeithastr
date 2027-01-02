import { UNIVERSAL_RULES } from "./rules";

/** One decision a replay made about one stock on one session. `qualified` means it passed the formula's own requirements. */
export interface Decision { ticker: string; date: string; qualified: boolean; bought: boolean; reason: string; /** Full formula score when the decision qualified; never a rounded display percentage. */ score?: number }
export type Observe = (decision: Decision) => void;

export interface DelayedPurchase { ticker: string; firstQualified: string; bought: string; waitSessions: number; /** Reached the two-month mark: a formal review, alongside the one-month one. */ formal: boolean; qualifications: number; heldBackBy: Record<string, number> }
export interface NeverPurchased { ticker: string; events: number; qualifications: number; first: string; last: string; spanSessions: number; formal: boolean; heldBackBy: Record<string, number> }

function byTicker(decisions: Iterable<Decision>): Map<string, Decision[]> {
  const map = new Map<string, Decision[]>();
  for (const d of decisions) { if (!d.qualified) continue; const list = map.get(d.ticker) ?? []; list.push(d); map.set(d.ticker, list); }
  for (const list of map.values()) list.sort((a, b) => a.date.localeCompare(b.date));
  return map;
}
const count = (into: Record<string, number>, reason: string) => { into[reason] = (into[reason] ?? 0) + 1; };
function indexer(sessions: readonly string[]) {
  const index = new Map(sessions.map((d, i) => [d, i]));
  return (date: string) => { const i = index.get(date); if (i === undefined) throw new Error(`Decision date ${date} is not a known session`); return i; };
}

/**
 * Audit one: stocks that kept qualifying for a long time (a month, about 21 sessions, to start) before they were finally bought.
 * A run of qualifying days stays one run while the gaps between them are at most `maxGapSessions`.
 * Both audits only raise a question for review: neither one buys, blocks or stops researching a stock.
 */
export function delayedPurchases(decisions: Iterable<Decision>, sessions: readonly string[], minWaitSessions: number = UNIVERSAL_RULES.delayedPurchaseSessions, maxGapSessions: number = UNIVERSAL_RULES.qualificationGapSessions): DelayedPurchase[] {
  const at = indexer(sessions);
  const out: DelayedPurchase[] = [];
  for (const [ticker, list] of byTicker(decisions)) {
    let first: Decision | null = null, previous = -1, qualifications = 0, heldBackBy: Record<string, number> = {};
    for (const d of list) {
      const i = at(d.date);
      if (!first || i - previous > maxGapSessions) { first = d; qualifications = 0; heldBackBy = {}; }
      qualifications++; previous = i;
      if (!d.bought) { count(heldBackBy, d.reason); continue; }
      const waitSessions = i - at(first.date);
      if (waitSessions >= minWaitSessions) out.push({ ticker, firstQualified: first.date, bought: d.date, waitSessions, formal: waitSessions >= UNIVERSAL_RULES.formalAuditSessions, qualifications, heldBackBy });
      first = null;
    }
  }
  return out.sort((a, b) => b.waitSessions - a.waitSessions || a.ticker.localeCompare(b.ticker));
}

/**
 * Audit two: stocks that qualified on several separate occasions and were never bought at all.
 * Qualifying days close together are one occasion, so a single week-long streak is not counted as repeated qualification.
 */
export function neverPurchased(decisions: Iterable<Decision>, sessions: readonly string[], minEvents: number = UNIVERSAL_RULES.repeatedQualificationEvents, maxGapSessions: number = UNIVERSAL_RULES.qualificationGapSessions): NeverPurchased[] {
  const at = indexer(sessions);
  const out: NeverPurchased[] = [];
  for (const [ticker, list] of byTicker(decisions)) {
    if (list.some((d) => d.bought)) continue;
    let events = 0, previous = -Infinity;
    const heldBackBy: Record<string, number> = {};
    for (const d of list) { const i = at(d.date); if (i - previous > maxGapSessions) events++; previous = i; count(heldBackBy, d.reason); }
    const spanSessions = at(list.at(-1)!.date) - at(list[0]!.date);
    if (events >= minEvents) out.push({ ticker, events, qualifications: list.length, first: list[0]!.date, last: list.at(-1)!.date, spanSessions, formal: spanSessions >= UNIVERSAL_RULES.formalAuditSessions, heldBackBy });
  }
  return out.sort((a, b) => b.events - a.events || b.qualifications - a.qualifications || a.ticker.localeCompare(b.ticker));
}

export interface StillWaiting { ticker: string; firstQualified: string; lastQualified: string; waitSessions: number; formal: boolean; qualifications: number; heldBackBy: Record<string, number> }
/**
 * The same question asked before any purchase happens: stocks in a qualifying run right now (last qualified within the gap)
 * that have waited a month or more without being bought. Also an audit only.
 */
export function stillWaiting(decisions: Iterable<Decision>, sessions: readonly string[], asOf: string, minWaitSessions: number = UNIVERSAL_RULES.delayedPurchaseSessions, maxGapSessions: number = UNIVERSAL_RULES.qualificationGapSessions): StillWaiting[] {
  const at = indexer(sessions), now = at(asOf);
  const out: StillWaiting[] = [];
  for (const [ticker, all] of byTicker(decisions)) {
    const list = all.filter((d) => d.date <= asOf);
    let first: Decision | null = null, previous = -1, qualifications = 0, heldBackBy: Record<string, number> = {};
    for (const d of list) {
      const i = at(d.date);
      if (!first || i - previous > maxGapSessions) { first = d; qualifications = 0; heldBackBy = {}; }
      qualifications++; previous = i;
      if (d.bought) first = null; else count(heldBackBy, d.reason);
    }
    if (!first || now - previous > maxGapSessions) continue;
    const waitSessions = now - at(first.date);
    if (waitSessions >= minWaitSessions) out.push({ ticker, firstQualified: first.date, lastQualified: sessions[previous]!, waitSessions, formal: waitSessions >= UNIVERSAL_RULES.formalAuditSessions, qualifications, heldBackBy });
  }
  return out.sort((a, b) => b.waitSessions - a.waitSessions || a.ticker.localeCompare(b.ticker));
}
