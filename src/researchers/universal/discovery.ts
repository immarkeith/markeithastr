import type { Market } from "../market";
import { suspectedSplit } from "../short-term/spike";
import { evidenceFor, likelyRange, type Evidence, type Range } from "./evidence";
import type { Regime } from "./regime";
import { UNIVERSAL_RULES, holdingHurdle, type Outcome, type UniversalRules } from "./rules";

/**
 * Discovery: what a researcher investigates, as opposed to what it buys. A department's reference move (say +10% in 5 sessions)
 * is only a reference point. Smaller profitable moves, moves that arrive faster than the reference holding time, and several
 * rising closes in a row whose total is worth having are all found and reviewed. Every number here starts low and may only be
 * lowered per stock by evidence: nothing in this file can stop a stock being researched, and nothing in it places a trade.
 */
export interface ReviewWindow { horizonSessions: number; targetGain: number; decisionLagSessions?: number }
/** Reference moves per department: starting definitions for review only, never trading rules. */
export const REVIEW_WINDOWS: Record<string, ReviewWindow> = {
  "day-2-day": { horizonSessions: 1, targetGain: 0.03, decisionLagSessions: 1 },
  "short-term-spike": { horizonSessions: 5, targetGain: 0.10 },
  "consumer-entertainment": { horizonSessions: 5, targetGain: 0.08 },
  "byob": { horizonSessions: 10, targetGain: 0.10 },
  "popular": { horizonSessions: 15, targetGain: 0.15 },
  "sports": { horizonSessions: 21, targetGain: 0.15 },
  "long-term": { horizonSessions: 63, targetGain: 0.25 },
};

/** The least a move must be to be a profitable one at all: a round trip's cost plus the minimum for the time held. */
export const minimumFloor = (sessions: number, rules: UniversalRules = UNIVERSAL_RULES) => rules.roundTripCost + holdingHurdle(sessions, rules);
/** Where a department starts looking: half its reference move (Short-Term: +5% against a +10% reference). */
export const startingFloor = (w: ReviewWindow, rules: UniversalRules = UNIVERSAL_RULES) => Math.max(minimumFloor(w.horizonSessions, rules), w.targetGain * rules.discoveryFloorShare);

/** A stock's own floor, learned from its past behaviour, overall and in each market mood it has enough history in. */
export interface StockFloor { floor: number; windows: number; byMood: Partial<Record<Regime, number>> }
export interface Discovery {
  ticker: string;
  /** The close at which the move was found: nothing later is used to find it. */
  date: string; startDate: string;
  /** Sessions the gain took, and the gain over them (the shortest stretch that reached the floor). */
  sessions: number; gain: number;
  /** Largest gain ending at this close over any stretch up to the reference holding time, or over the current run of rising closes. */
  bestGain: number;
  tier: "reference" | "smaller";
  /** Reached in fewer sessions than the reference holding time. */
  faster: boolean;
  /** Rising closes in a row ending here; `accumulated` when the run's total reached the floor though no single session did. */
  risingSessions: number; accumulated: boolean;
  floor: number; ownFloor: boolean;
}

/**
 * Walks every stock once, in date order, and reports a move at the close where it first shows: the gain over any stretch of up
 * to the reference holding time (so one strong session counts), or over an unbroken run of rising closes however long, reaches
 * the stock's floor. A move already reported is not reported again within one holding time unless it grows from "smaller" to
 * "reference". The whole history is always walked, so the same day gives the same answer whenever it is asked. Stretches that
 * cross a price jump that looks like a stock split are never measured.
 */
export function scanDiscoveries(market: Market, window: ReviewWindow, emit: (d: Discovery, index: number) => void,
  options: { floors?: ReadonlyMap<string, StockFloor>; moods?: ReadonlyMap<string, Regime>; fromIndex?: number; toIndex?: number; rules?: UniversalRules } = {}): void {
  const rules = options.rules ?? UNIVERSAL_RULES, { sessions, tickers, series } = market;
  const h = window.horizonSessions, start = startingFloor(window, rules), least = minimumFloor(h, rules);
  const from = options.fromIndex ?? 0, to = options.toIndex ?? sessions.length - 1;
  const moodAt = options.moods ? sessions.map((d) => options.moods!.get(d)) : null;
  for (let ti = 0; ti < tickers.length; ti++) {
    const { o, c } = series[ti]!, own = options.floors?.get(tickers[ti]!);
    let previous = 0, splitFrom = 0, run = 0, runBase = -1, biggestStep = 0, last = -1;
    const lastEmit = [-Infinity, -Infinity, -Infinity];
    for (let t = 0; t <= to; t++) {
      const close = c[t]!;
      if (Number.isNaN(close)) continue;
      if (last >= 0) {
        const before = c[last]!;
        if (suspectedSplit(before, o[t]!)) { splitFrom = t; run = 0; previous = 0; }
        else if (close > before) { if (run === 0) { runBase = last; biggestStep = 0; } run++; biggestStep = Math.max(biggestStep, close / before - 1); }
        else run = 0;
      }
      last = t;
      const mood = moodAt?.[t], learned = own ? (mood && own.byMood[mood] !== undefined ? own.byMood[mood]! : own.floor) : start;
      const floor = Math.max(least, Math.min(start, learned)), reference = Math.max(window.targetGain, floor);
      let best = -Infinity, shortest = 0, gain = 0;
      for (let n = 1; n <= h; n++) {
        const b = t - n;
        if (b < splitFrom) break;
        const base = c[b]!;
        if (!(base > 0)) continue;
        const g = close / base - 1;
        if (g > best) best = g;
        if (!shortest && g >= floor) { shortest = n; gain = g; }
      }
      const runGain = run > 0 && runBase >= splitFrom ? close / c[runBase]! - 1 : 0;
      const streak = run >= rules.streakMinSessions && runGain >= floor;
      if (streak) { if (runGain > best) best = runGain; if (!shortest) { shortest = t - runBase; gain = runGain; } }
      const status = !shortest ? 0 : best >= reference ? 2 : 1;
      if (status > previous && t - lastEmit[status]! >= h) {
        lastEmit[status] = t; if (status === 2) lastEmit[1] = t;
        if (t >= from) emit({ ticker: tickers[ti]!, date: sessions[t]!, startDate: sessions[t - shortest]!, sessions: shortest, gain, bestGain: best, tier: status === 2 ? "reference" : "smaller",
          faster: shortest < h, risingSessions: run, accumulated: streak && biggestStep < floor, floor, ownFloor: floor < start }, t);
      }
      previous = status;
    }
  }
}

const quantile = (sorted: readonly number[], p: number) => { const at = (sorted.length - 1) * p, lo = Math.floor(at), hi = Math.ceil(at); return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (at - lo); };
/**
 * Each stock's own floor, from finished windows up to `through` only: a set point in the spread of its past best gains over the
 * department's holding time, overall and per market mood. It never goes above the department's starting floor (learning may
 * widen what is investigated, not narrow it) nor below the least profitable move. Stocks with too little history, or whose
 * own figure is not lower than the starting floor, simply keep the starting floor and are not listed.
 * A learned floor is provisional until moves found with it are followed by profit: see `followThrough`.
 */
export function learnFloors(market: Market, window: ReviewWindow, options: { through?: string; moods?: ReadonlyMap<string, Regime>; rules?: UniversalRules } = {}): Map<string, StockFloor> {
  const rules = options.rules ?? UNIVERSAL_RULES, { sessions, tickers, series } = market, h = window.horizonSessions;
  let end = sessions.length - 1;
  if (options.through !== undefined) while (end >= 0 && sessions[end]! > options.through) end--;
  const start = startingFloor(window, rules), least = minimumFloor(h, rules), out = new Map<string, StockFloor>();
  const fit = (values: number[]) => (values.length >= rules.discoveryMinWindows ? Math.max(least, Math.min(start, quantile(values.sort((a, b) => a - b), rules.discoveryPercentile))) : undefined);
  for (let ti = 0; ti < tickers.length; ti++) {
    const { o, c } = series[ti]!, all: number[] = [], byMood: Record<Regime, number[]> = { bull: [], bear: [], sideways: [] };
    for (let s = 0; s + h <= end; s += h) {
      const base = c[s]!;
      if (!(base > 0)) continue;
      let best = -Infinity, last = base, split = false;
      for (let k = s + 1; k <= s + h; k++) {
        const close = c[k]!;
        if (Number.isNaN(close)) continue;
        if (suspectedSplit(last, o[k]!)) { split = true; break; }
        last = close; if (close > best) best = close;
      }
      if (split || best === -Infinity) continue;
      all.push(best / base - 1);
      const mood = options.moods?.get(sessions[s]!);
      if (mood) byMood[mood].push(best / base - 1);
    }
    const floor = fit([...all]);
    if (floor === undefined) continue;
    const moods: StockFloor["byMood"] = {};
    for (const mood of ["bull", "bear", "sideways"] as const) { const f = fit(byMood[mood]); if (f !== undefined && f < start) moods[mood] = f; }
    if (floor < start || Object.keys(moods).length) out.set(tickers[ti]!, { floor, windows: all.length, byMood: moods });
  }
  return out;
}

/** True when a recommendation was held at some point between a move's start and the close it was found at. */
export function heldDuring(outcomes: readonly Outcome[]): (d: Pick<Discovery, "ticker" | "startDate" | "date">) => boolean {
  const held = new Map<string, Array<[string, string]>>();
  for (const o of outcomes) { const list = held.get(o.ticker) ?? []; list.push([o.entryDate, o.exitDate ?? "9999-12-31"]); held.set(o.ticker, list); }
  return (d) => (held.get(d.ticker) ?? []).some(([entry, exit]) => entry <= d.date && exit > d.startDate);
}

export interface FollowGroup {
  found: number; finished: number;
  /** Of finished ones: share still up after the holding time, with its likely range, and how much evidence that is. */
  stillUpShare: number | null; range: Range | null; evidence: Evidence;
  /** Profitability, risk and holding time of acting at the close a move was found: average result, best and worst close on the way, sessions to the best close. */
  averageAfter: number | null; averageBest: number | null; averageWorst: number | null; averageSessionsToBest: number | null;
}
/**
 * Validation of what discovery finds: for each move, what the stock did over the department's holding time AFTER the close it
 * was found at. Grouped so a floor can be judged on profitability, risk and holding time, per kind of move and per market mood.
 * Measured on history it is examined evidence; only moves found after a floor was learned test that floor on unseen prices.
 */
export function followThrough(market: Market, window: ReviewWindow, moods?: ReadonlyMap<string, Regime>, rules: UniversalRules = UNIVERSAL_RULES) {
  const { sessions, tickers, series } = market, stock = new Map(tickers.map((t, i) => [t, i])), h = window.horizonSessions;
  const sums = new Map<string, { found: number; n: number; up: number; after: number; best: number; worst: number; toBest: number }>();
  const group = (key: string) => { let g = sums.get(key); if (!g) { g = { found: 0, n: 0, up: 0, after: 0, best: 0, worst: 0, toBest: 0 }; sums.set(key, g); } return g; };
  return {
    add(d: Discovery, index: number): void {
      const keys = ["all", d.tier === "reference" ? "reference" : d.ownFloor ? "smaller_on_own_floor" : "smaller_on_starting_floor"];
      if (d.faster) keys.push("faster_than_reference_time");
      if (d.sessions === 1) keys.push("in_one_session");
      if (d.accumulated) keys.push("consecutive_smaller_gains");
      const mood = moods?.get(d.date);
      if (mood) keys.push(`market_${mood}`);
      for (const k of keys) group(k).found++;
      if (index + h > sessions.length - 1) return;
      const { o, c } = series[stock.get(d.ticker)!]!, base = c[index]!;
      let best = -Infinity, worst = Infinity, bestAt = 0, end: number | null = null, last = base;
      for (let k = index + 1; k <= index + h; k++) {
        const close = c[k]!;
        if (Number.isNaN(close)) continue;
        if (suspectedSplit(last, o[k]!)) return;
        last = close; end = close / base - 1;
        if (end > best) { best = end; bestAt = k - index; }
        if (end < worst) worst = end;
      }
      if (end === null) return;
      for (const k of keys) { const g = group(k); g.n++; if (end > 0) g.up++; g.after += end; g.best += best; g.worst += worst; g.toBest += bestAt; }
    },
    report(): Record<string, FollowGroup> {
      const out: Record<string, FollowGroup> = {};
      for (const [key, g] of [...sums].sort((a, b) => a[0].localeCompare(b[0]))) out[key] = { found: g.found, finished: g.n, stillUpShare: g.n ? g.up / g.n : null, range: likelyRange(g.up, g.n, rules), evidence: evidenceFor(g.n, rules),
        averageAfter: g.n ? g.after / g.n : null, averageBest: g.n ? g.best / g.n : null, averageWorst: g.n ? g.worst / g.n : null, averageSessionsToBest: g.n ? g.toBest / g.n : null };
      return out;
    },
  };
}

export interface DiscoveryReview {
  found: number; reference: number; smaller: number; faster: number; inOneSession: number; consecutiveSmallerGains: number; onOwnFloor: number; caught: number;
  turnedAwayBy: Record<string, number>;
  missed: Array<Discovery & { reason: string | null }>;
}
/** One version's view of the moves found: which it was holding, which it missed and what turned those away. */
export function reviewDiscoveries(found: readonly Discovery[], outcomes: readonly Outcome[], options: { universe?: ReadonlySet<string>; reasonAt?: (ticker: string, startDate: string) => string | undefined } = {}): DiscoveryReview {
  const held = heldDuring(outcomes);
  const r: DiscoveryReview = { found: 0, reference: 0, smaller: 0, faster: 0, inOneSession: 0, consecutiveSmallerGains: 0, onOwnFloor: 0, caught: 0, turnedAwayBy: {}, missed: [] };
  for (const d of found) {
    if (options.universe && !options.universe.has(d.ticker)) continue;
    r.found++; r[d.tier]++;
    if (d.faster) r.faster++;
    if (d.sessions === 1) r.inOneSession++;
    if (d.accumulated) r.consecutiveSmallerGains++;
    if (d.ownFloor) r.onOwnFloor++;
    if (held(d)) { r.caught++; continue; }
    const reason = options.reasonAt?.(d.ticker, d.startDate) ?? null, why = reason ?? "not_looked_at_or_no_decision_recorded";
    r.turnedAwayBy[why] = (r.turnedAwayBy[why] ?? 0) + 1;
    r.missed.push({ ...d, reason });
  }
  r.missed.sort((a, b) => b.bestGain - a.bestGain || a.ticker.localeCompare(b.ticker));
  return r;
}

/** Compact saved form of learned floors: one row per stock that earned a floor of its own. */
export const FLOOR_COLUMNS = ["ticker", "floor", "windows", "bull", "bear", "sideways"] as const;
export type FloorRow = [string, number, number, number | null, number | null, number | null];
export interface FloorFile { department: string; rules: string; learnedThrough: string; horizonSessions: number; referenceGain: number; startingFloor: number; status: "provisional"; columns: readonly string[]; rows: FloorRow[] }
const r4 = (v: number | undefined) => (v === undefined ? null : Number(v.toFixed(4)));
export function floorsToFile(department: string, window: ReviewWindow, learnedThrough: string, floors: ReadonlyMap<string, StockFloor>, rules: UniversalRules = UNIVERSAL_RULES): FloorFile {
  return { department, rules: rules.version, learnedThrough, horizonSessions: window.horizonSessions, referenceGain: window.targetGain, startingFloor: startingFloor(window, rules), status: "provisional", columns: FLOOR_COLUMNS,
    rows: [...floors].sort((a, b) => a[0].localeCompare(b[0])).map(([ticker, f]) => [ticker, r4(f.floor)!, f.windows, r4(f.byMood.bull), r4(f.byMood.bear), r4(f.byMood.sideways)]) };
}
export function floorsFromFile(file: FloorFile): Map<string, StockFloor> {
  if (file.columns.join() !== FLOOR_COLUMNS.join()) throw new Error("Saved discovery floors have unexpected columns");
  return new Map(file.rows.map(([ticker, floor, windows, bull, bear, sideways]) => {
    const byMood: StockFloor["byMood"] = {};
    if (bull !== null) byMood.bull = bull; if (bear !== null) byMood.bear = bear; if (sideways !== null) byMood.sideways = sideways;
    return [ticker, { floor, windows, byMood }];
  }));
}
