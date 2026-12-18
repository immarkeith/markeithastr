import type { IntradayBar } from "./types";

/**
 * Permissive "worth a second look" retention screen. It only decides which stocks keep fifteen-minute bars;
 * it is deliberately far looser than, and never feeds, any researcher's buy threshold or saved result.
 */
export type ScreenGroup = "byob" | "sports" | "long-term" | "short-term" | "popular" | "day-2-day" | "consumer-entertainment" | "holdings" | "market";
/** Owner order: automatic groups first, then market-wide researchers. Each stock is stored once however many groups pick it. */
export const SCREEN_ORDER: ScreenGroup[] = ["byob", "sports", "long-term", "short-term", "popular", "day-2-day", "consumer-entertainment", "holdings", "market"];
export const AUTOMATIC_GROUPS: ScreenGroup[] = ["byob", "sports", "consumer-entertainment", "holdings", "market"];

/** Reference values through the last completed session; null when history is too thin (that gate then stays shut). */
export interface ScreenBaseline { prevClose: number | null; avgVolume20: number | null; avgDollarVolume20: number | null; high63: number | null; close63: number | null; sma50: number | null; close5: number | null; marketRet63: number | null }
/** The session being screened: a finished day after the close, or the day so far during market hours. */
export interface DayState { open: number; high: number; low: number; price: number; volume: number }

export const RETENTION_RULES = {
  version: "retention-screen-v1",
  /** A stock leaves the list only after this many days without requalifying; its stored bars are kept and age normally. */
  expireDays: 90,
  /** About 250 MB of fifteen-minute bars over three months; automatic groups are never blocked by it. */
  maxRetained: 1525,
  /** Intraday tables at or above this size raise the owner's storage alert. */
  warnBytes: 300_000_000,
  minPrice: 1,
  longTerm: { minScore: 28, minPrice: 3, minAvgVolume: 30_000, minHighProximity: 0.8, maxMarketLagPts: 15 },
  shortTerm: { minScore: 50, minRelVolume: 0.9 },
  popular: { minScore: 32, minDollarSurge: 1.0 },
  day2day: { minScore: 60, minGap: -0.02, maxGap: 0.15 },
};
export type RetentionRules = typeof RETENTION_RULES;

const ok = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
const scale = (v: number, lo: number, hi: number) => Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100));
/** Missing inputs are omitted and the rest renormalised, never scored neutral. */
function mean(parts: Array<number | null>): number | null {
  const present = parts.filter((p): p is number => p !== null && Number.isFinite(p));
  return present.length ? present.reduce((a, b) => a + b, 0) / present.length : null;
}

export function screenReasons(b: ScreenBaseline, d: DayState, rules: RetentionRules = RETENTION_RULES): ScreenGroup[] {
  const out: ScreenGroup[] = [];
  if (![d.open, d.high, d.low, d.price].every(ok) || !Number.isFinite(d.volume) || d.volume < 0 || d.price < rules.minPrice || !ok(b.prevClose)) return out;
  const change = d.price / b.prevClose - 1;
  const relVolume = ok(b.avgVolume20) ? d.volume / b.avgVolume20 : null;
  const rangePosition = d.high > d.low ? (d.price - d.low) / (d.high - d.low) : null;

  const lt = rules.longTerm;
  if (d.price >= lt.minPrice && ok(b.avgVolume20) && b.avgVolume20 >= lt.minAvgVolume && ok(b.high63) && ok(b.close63) && b.marketRet63 !== null && Number.isFinite(b.marketRet63)) {
    const proximity = d.price / b.high63, lag = (d.price / b.close63 - 1) * 100 - b.marketRet63;
    const score = mean([scale(proximity, lt.minHighProximity, 1), scale(lag, -lt.maxMarketLagPts, lt.maxMarketLagPts), ok(b.sma50) ? scale(d.price / b.sma50 - 1, -0.1, 0.1) : null]);
    if (proximity >= lt.minHighProximity && lag >= -lt.maxMarketLagPts && score !== null && score >= lt.minScore) out.push("long-term");
  }
  if (relVolume !== null && relVolume >= rules.shortTerm.minRelVolume) {
    const score = mean([scale(relVolume, rules.shortTerm.minRelVolume, 3), scale(change, -0.02, 0.08), rangePosition === null ? null : rangePosition * 100]);
    if (score !== null && score >= rules.shortTerm.minScore) out.push("short-term");
  }
  if (ok(b.avgDollarVolume20)) {
    const surge = (d.volume * d.price) / b.avgDollarVolume20;
    const score = mean([scale(surge, rules.popular.minDollarSurge, 4), scale(Math.abs(change), 0, 0.06), ok(b.close5) ? scale(d.price / b.close5 - 1, -0.05, 0.15) : null]);
    if (surge >= rules.popular.minDollarSurge && score !== null && score >= rules.popular.minScore) out.push("popular");
  }
  const gap = d.open / b.prevClose - 1;
  if (gap >= rules.day2day.minGap && gap <= rules.day2day.maxGap) {
    const score = mean([scale(gap, rules.day2day.minGap, 0.05), relVolume === null ? null : scale(relVolume, 0.5, 2), scale(change, -0.03, 0.05)]);
    if (score !== null && score >= rules.day2day.minScore) out.push("day-2-day");
  }
  return out;
}

/** The day so far, per stock, from completed fifteen-minute bars of one session. */
export function dayStates(bars: IntradayBar[]): Map<string, DayState> {
  const sorted = [...bars].sort((a, b) => a.bar_time.localeCompare(b.bar_time)), out = new Map<string, DayState>();
  for (const bar of sorted) {
    const s = out.get(bar.ticker);
    if (!s) out.set(bar.ticker, { open: bar.open, high: bar.high, low: bar.low, price: bar.close, volume: bar.volume });
    else { s.high = Math.max(s.high, bar.high); s.low = Math.min(s.low, bar.low); s.price = bar.close; s.volume += bar.volume; }
  }
  return out;
}

export interface WaterfallRow { group: ScreenGroup; count: number; added: number; cumulative: number }
/** Individual count per group, and how many new unique stocks each adds in the owner's order. */
export function waterfall(groups: Partial<Record<ScreenGroup, Iterable<string>>>): { rows: WaterfallRow[]; unique: string[] } {
  const seen = new Set<string>(), rows: WaterfallRow[] = [];
  for (const group of SCREEN_ORDER) {
    const members = new Set(groups[group] ?? []);
    if (!members.size) continue;
    let added = 0;
    for (const t of members) if (!seen.has(t)) { seen.add(t); added++; }
    rows.push({ group, count: members.size, added, cumulative: seen.size });
  }
  return { rows, unique: [...seen].sort() };
}

export interface UniverseRow { ticker: string; as_of: string; baseline: ScreenBaseline; retained: boolean; automatic: boolean; reasons: string[]; first_qualified: string | null; last_qualified: string | null }
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
/**
 * Applies one screening pass to the saved list. Qualifying keeps or adds a stock; automatic groups skip the score and the cap;
 * a stock is dropped from future collection only after `expireDays` without requalifying. Nothing here deletes stored bars.
 */
export function updateRetention(existing: UniverseRow[], qualified: Map<string, ScreenGroup[]>, date: string, rules: RetentionRules = RETENTION_RULES) {
  const rows = new Map(existing.map((r) => [r.ticker, { ...r, reasons: [...r.reasons] }]));
  const changed = new Set<string>(), added: string[] = [], deferred: string[] = [], expired: string[] = [];
  const isAuto = (groups: ScreenGroup[]) => groups.some((g) => AUTOMATIC_GROUPS.includes(g));
  let count = [...rows.values()].filter((r) => r.retained).length;
  // Automatic groups first, then the stocks picked by the most researchers, so the cap never displaces an owner-guaranteed name.
  const order = [...qualified.entries()].filter(([, g]) => g.length).sort((a, b) => Number(isAuto(b[1])) - Number(isAuto(a[1])) || b[1].length - a[1].length || a[0].localeCompare(b[0]));
  for (const [ticker, groups] of order) {
    const auto = isAuto(groups);
    const row = rows.get(ticker) ?? { ticker, as_of: date, baseline: emptyBaseline(), retained: false, automatic: false, reasons: [], first_qualified: null, last_qualified: null };
    if (!row.retained) {
      if (!auto && count >= rules.maxRetained) { deferred.push(ticker); continue; }
      row.retained = true; count++; added.push(ticker);
    }
    const reasons = [...new Set([...row.reasons, ...groups])].sort();
    if (row.last_qualified !== date || reasons.length !== row.reasons.length || row.automatic !== (row.automatic || auto) || added.includes(ticker)) changed.add(ticker);
    row.reasons = reasons; row.automatic = row.automatic || auto; row.first_qualified ??= date; row.last_qualified = date;
    rows.set(ticker, row);
  }
  for (const row of rows.values()) {
    if (!row.retained || qualified.get(row.ticker)?.length || !row.last_qualified || dayDiff(date, row.last_qualified) <= rules.expireDays) continue;
    row.retained = false; row.automatic = false; row.reasons = []; expired.push(row.ticker); changed.add(row.ticker);
  }
  const all = [...rows.values()];
  return { rows: all, changed: all.filter((r) => changed.has(r.ticker)), retained: all.filter((r) => r.retained).map((r) => r.ticker).sort(), added: added.sort(), deferred: deferred.sort(), expired: expired.sort() };
}
export const emptyBaseline = (): ScreenBaseline => ({ prevClose: null, avgVolume20: null, avgDollarVolume20: null, high63: null, close63: null, sma50: null, close5: null, marketRet63: null });

/** Three months of fifteen-minute bars: 26 per session, 63 sessions, about 100 bytes a row with its index. */
export const estimateDetailBytes = (tickers: number) => tickers * 26 * 63 * 100;

/** Session-aligned daily columns; NaN marks an absent bar and is never filled in. */
export interface DailyColumns { o: ArrayLike<number>; h: ArrayLike<number>; l: ArrayLike<number>; c: ArrayLike<number>; v: ArrayLike<number> }
function tail(x: ArrayLike<number>, end: number, len: number): number[] {
  const out: number[] = [];
  for (let i = Math.max(0, end - len + 1); i <= end; i++) { const v = x[i]; if (v !== undefined && Number.isFinite(v)) out.push(v); }
  return out;
}
const avg = (x: number[], need: number) => x.length >= need ? x.reduce((a, b) => a + b, 0) / x.length : null;
const at = (x: ArrayLike<number>, i: number) => { const v = i >= 0 ? x[i] : undefined; return v !== undefined && Number.isFinite(v) ? v : null; };
/** 63-session return in percentage points, or null when either end is absent. */
export function return63(s: DailyColumns, i: number): number | null { const a = at(s.c, i - 63), b = at(s.c, i); return a && b ? (b / a - 1) * 100 : null; }
/** Reference values through session `i` inclusive, for screening the following session. At least half of each window must exist. */
export function baselineAt(s: DailyColumns, i: number, marketRet63: number | null): ScreenBaseline {
  const dollars: number[] = [];
  for (let k = Math.max(0, i - 19); k <= i; k++) { const c = at(s.c, k), v = at(s.v, k); if (c !== null && v !== null) dollars.push(c * v); }
  const highs = tail(s.h, i, 63);
  return { prevClose: at(s.c, i), avgVolume20: avg(tail(s.v, i, 20), 10), avgDollarVolume20: avg(dollars, 10), high63: highs.length >= 32 ? Math.max(...highs) : null,
    close63: at(s.c, i - 63), sma50: avg(tail(s.c, i, 50), 25), close5: at(s.c, i - 5), marketRet63 };
}
export function dayAt(s: DailyColumns, i: number): DayState | null {
  const open = at(s.o, i), high = at(s.h, i), low = at(s.l, i), price = at(s.c, i), volume = at(s.v, i);
  return open !== null && high !== null && low !== null && price !== null && volume !== null ? { open, high, low, price, volume } : null;
}
