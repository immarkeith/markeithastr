import { easternDate, easternDateTimeToUtc, completedSessions, addUtcDays } from "./calendar.js";
import type { AlpacaMarketDataClient } from "./alpaca.js";
import { chunks } from "./gaps.js";
import type { IntradayBar, IntradayTimeframe } from "./types.js";
import { dayStates, screenReasons, RETENTION_RULES, type RetentionRules, type ScreenGroup, type UniverseRow } from "./retention-screen.js";

export interface HoldingSnapshot { researcher: string; runKey: string; asOf: string; holdings: Array<{ ticker: string; entryDate: string; exitDate: string | null; status: "open" | "closed" | "unresolved" }> }
export const CORE_MARKET_TICKERS = ["SPY", "QQQ", "DIA"];
/** The database keeps one rolling month of original fifteen-minute bars; older sessions live in verified Drive archives. */
export const WORKING_WINDOW_DAYS = 30;
/** Database size at which saving stops, well inside the free plan. The owner's warning comes earlier, at RETENTION_RULES.warnBytes. */
export const STORAGE_STOP_BYTES = 430_000_000;
/** Fifteen-minute bars are what ASTR pulls; five-minute bars are legacy rows from before the owner's schedule change and only age out. */
export const DETAIL_TIMEFRAME: IntradayTimeframe = "15Min", DETAIL_TIMEFRAMES: IntradayTimeframe[] = ["5Min", "15Min"], DETAIL_MS = 900_000;
/** Runs up to this long after the close still collect, so the final bar of the day and a full-day check are never skipped. */
export const POST_CLOSE_MS = 45 * 60_000;
const HOUR_MS = 3_600_000, DAY_MS = 86_400_000;
/** Start of the database working window; a backfill never reaches further back than this. */
export function intradayCutoff(now: Date): Date {
  if (!Number.isFinite(now.getTime())) throw new Error("Invalid intraday clock");
  return new Date(now.getTime() - WORKING_WINDOW_DAYS * DAY_MS);
}
/** Historical open trades are NOT current holdings; stale selected snapshots must fail rather than masquerade as live. */
export function selectIntradayTickers(snapshots: HoldingSnapshot[], expectedAsOf: string, monitored?: string[]): string[] {
  const selected = new Set(monitored ?? CORE_MARKET_TICKERS), identities = new Set<string>();
  for (const source of snapshots) {
    if (!source.researcher || !source.runKey || identities.has(source.researcher) || source.asOf !== expectedAsOf || !Array.isArray(source.holdings)) throw new Error("Stale, duplicate or invalid researcher holding snapshot");
    identities.add(source.researcher);
    for (const holding of source.holdings) {
      if (!holding || !/^[A-Z][A-Z0-9.-]{0,14}$/.test(holding.ticker) || !/^\d{4}-\d{2}-\d{2}$/.test(holding.entryDate) || !["open", "closed", "unresolved"].includes(holding.status) ||
          (holding.exitDate !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(holding.exitDate) || holding.exitDate < holding.entryDate)) ||
          (holding.status === "open" && holding.exitDate !== null) || (holding.status === "closed" && holding.exitDate === null)) throw new Error("Invalid simulated holding lifecycle");
      if (holding.status === "open" && holding.exitDate === null && holding.entryDate <= expectedAsOf) selected.add(holding.ticker);
    }
  }
  for (const ticker of selected) if (!/^[A-Z][A-Z0-9.-]{0,14}$/.test(ticker)) throw new Error("Invalid intraday ticker");
  return [...selected].sort();
}

/** Empty storage or a missed completed exchange session triggers full retained-window catch-up. */
export function requiresIntradayBackfill(latest5m: string | null, completedDate: string): boolean {
  if (!latest5m) return true;
  if (!Number.isFinite(Date.parse(latest5m))) throw new Error("Invalid stored intraday coverage timestamp");
  return easternDate(new Date(latest5m)) < completedDate;
}

export interface IntradayPlan { now: Date;
  /** After-close check: re-pull the whole latest completed session and fill anything missing. Never re-scores stocks. */
  audit?: boolean;
  /** With the after-close check only: a specific completed session (YYYY-MM-DD) instead of the latest one. */
  session?: string; snapshots?: HoldingSnapshot[]; monitoredTickers?: string[]; backfill?: boolean; fallbackToCore?: boolean;
  /** Whole-market screening rows. Every listed stock is scanned at every run, whatever it scored earlier. */
  universe?: UniverseRow[];
  /** Owner-guaranteed names (BYOB, Sports, tracked brands): kept without any score. */
  automatic?: Partial<Record<ScreenGroup, string[]>>; rules?: RetentionRules }
/**
 * Only fifteen-minute bars are pulled; hourly and daily views are built on demand and never stored.
 * Returns the whole scanned market for today plus who qualified; the caller stores only the retained list.
 */
export async function collectIntraday(client: AlpacaMarketDataClient, plan: IntradayPlan) {
  const now = plan.now, today = easternDate(now);
  const sessions = await client.getCalendar(addUtcDays(today, -14), today);
  if (plan.session && !plan.audit) throw new Error("A specific session can only be requested with the after-close check");
  const done = completedSessions(sessions, now);
  const session = plan.audit ? (plan.session ? done.find((s) => s.date === plan.session) : done.at(-1)) : sessions.find((s) => s.date === today);
  const open = session ? easternDateTimeToUtc(session.date, session.open) : null, close = session ? easternDateTimeToUtc(session.date, session.close) : null;
  const inWindow = Boolean(open && close && now >= open && now.getTime() <= close.getTime() + POST_CLOSE_MS);
  const empty = { sessionOpen: null as string | null, sessionClose: null as string | null, bars: [] as IntradayBar[], tickers: [] as string[], asOf: null as string | null, holdingsWarning: null as string | null, qualified: new Map<string, ScreenGroup[]>(), sessionClosed: false, sessionDate: null as string | null };
  if (plan.audit && plan.backfill) throw new Error("The after-close check and a historical backfill cannot run together");
  if (!plan.backfill && !plan.audit && !inWindow) return { mode: "outside_regular_session", ...empty };
  const asOf = completedSessions(sessions, now).at(-1)?.date;
  if (plan.audit && !session) throw new Error("No completed session available to check");
  if (!asOf) throw new Error("No completed session available to validate holding snapshots");
  let held: string[], holdingsWarning: string | null = null;
  try { held = selectIntradayTickers(plan.snapshots ?? [], asOf, plan.monitoredTickers); }
  catch (error) {
    // Self-healing: an unusable holdings list must not stop market collection, and stale holdings are never treated as current.
    if (!plan.fallbackToCore) throw error;
    holdingsWarning = error instanceof Error ? error.message : "Unusable holding snapshots";
    held = selectIntradayTickers([], asOf, plan.monitoredTickers);
  }
  const core = new Set(plan.monitoredTickers ?? CORE_MARKET_TICKERS);
  const qualified = new Map<string, ScreenGroup[]>();
  const mark = (ticker: string, group: ScreenGroup) => { if (/^[A-Z][A-Z0-9.-]{0,14}$/.test(ticker)) qualified.set(ticker, [...new Set([...(qualified.get(ticker) ?? []), group])]); };
  for (const [group, list] of Object.entries(plan.automatic ?? {})) for (const ticker of list ?? []) mark(ticker, group as ScreenGroup);
  for (const ticker of held) mark(ticker, core.has(ticker) ? "market" : "holdings");
  const universe = plan.universe ?? [];
  const retained = universe.filter((r) => r.retained).map((r) => r.ticker);
  // A backfill never pulls the whole market for past days: only stocks already on the retained list.
  const tickers = [...new Set([...qualified.keys(), ...retained, ...(plan.backfill ? [] : universe.map((r) => r.ticker))])].sort();
  // Start at a whole hour so the oldest stored block is never a fragment.
  const cutoff = new Date(Math.ceil(intradayCutoff(now).getTime() / HOUR_MS) * HOUR_MS);
  // Delay one full interval: never store a still-forming OHLC bar.
  const terminal = plan.audit ? close! : new Date(Math.floor(now.getTime() / DETAIL_MS) * DETAIL_MS);
  // Forward-only: today's session from its open, which also brings a late qualifier's earlier bars.
  const start = plan.backfill ? cutoff : open!;
  const output = new Map<string, IntradayBar>();
  if (terminal > start) for (const batch of chunks(tickers, 100)) {
    for (const bar of await client.getIntradayBars(batch, DETAIL_TIMEFRAME, start.toISOString(), terminal.toISOString())) {
      const time = Date.parse(bar.bar_time);
      if (time < cutoff.getTime() || time + DETAIL_MS > terminal.getTime()) continue;
      output.set(`${bar.ticker}\u0000${bar.bar_time}`, { ...bar, bar_time: new Date(time).toISOString() });
    }
  }
  // Backfill gets the full calendar, so holiday and pre/postmarket bars never slip in.
  const calendar = plan.backfill ? await client.getCalendar(easternDate(cutoff), today) : sessions;
  const valid = new Map(calendar.map((s) => [s.date, { open: easternDateTimeToUtc(s.date, s.open).getTime(), close: easternDateTimeToUtc(s.date, s.close).getTime() }]));
  const bars = [...output.values()].filter((bar) => {
    const time = Date.parse(bar.bar_time), market = valid.get(easternDate(new Date(time)));
    return market && time + DETAIL_MS > market.open && time < market.close;
  });
  // The after-close check only fills bars: stored baselines may already include this session, so scoring here would be invalid.
  if (!plan.backfill && !plan.audit && universe.length) {
    const baselines = new Map(universe.map((r) => [r.ticker, r.baseline]));
    for (const [ticker, day] of dayStates(bars)) {
      const baseline = baselines.get(ticker);
      if (baseline) for (const group of screenReasons(baseline, day, plan.rules ?? RETENTION_RULES)) mark(ticker, group);
    }
  }
  return { mode: "completed_interval_collection", bars, tickers, asOf, holdingsWarning, qualified, sessionClosed: Boolean(close && now >= close), sessionDate: session?.date ?? null,
    sessionOpen: open?.toISOString() ?? null, sessionClose: close?.toISOString() ?? null };
}

/**
 * End-of-day completeness: every fifteen-minute interval of the session (26 on a regular day, 14 on an early close) must have
 * provider bars, and every provider bar for a retained stock must be stored. Absent prices are reported, never synthesized.
 */
export function auditCoverage(open: string, close: string, provider: IntradayBar[], retained: IntradayBar[], stored: Set<string>) {
  const start = Date.parse(open), end = Date.parse(close);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) throw new Error("Invalid session window for the completeness check");
  const iso = (time: string) => new Date(time).toISOString();
  const expected: string[] = [];
  for (let time = start; time < end; time += DETAIL_MS) expected.push(new Date(time).toISOString());
  const seen = new Set(provider.map((b) => iso(b.bar_time)));
  const missingIntervals = expected.filter((time) => !seen.has(time));
  const unsavedBars = retained.filter((b) => !stored.has(`${b.ticker}|${iso(b.bar_time)}`)).length;
  return { expectedIntervals: expected.length, coveredIntervals: expected.length - missingIntervals.length, missingIntervals, unsavedBars,
    complete: missingIntervals.length === 0 && unsavedBars === 0 };
}

/** One hourly bar per ticker and UTC clock hour, built only from stored detailed bars. */
export function toHourlyBars(bars: IntradayBar[]): IntradayBar[] {
  const blocks = new Map<string, IntradayBar[]>();
  for (const bar of bars) {
    const time = Date.parse(bar.bar_time);
    if (!Number.isFinite(time)) throw new Error("Invalid stored intraday timestamp");
    const key = `${bar.ticker}\u0000${Math.floor(time / HOUR_MS) * HOUR_MS}`;
    blocks.set(key, [...(blocks.get(key) ?? []), bar]);
  }
  return [...blocks.entries()].map(([key, block]) => {
    const sorted = block.sort((a, b) => Date.parse(a.bar_time) - Date.parse(b.bar_time));
    return { ticker: sorted[0]!.ticker, bar_time: new Date(Number(key.split("\u0000")[1])).toISOString(), open: sorted[0]!.open,
      high: Math.max(...sorted.map((b) => b.high)), low: Math.min(...sorted.map((b) => b.low)), close: sorted.at(-1)!.close,
      volume: sorted.reduce((sum, b) => sum + b.volume, 0) };
  }).sort((a, b) => a.bar_time.localeCompare(b.bar_time) || a.ticker.localeCompare(b.ticker));
}

/** One bar per ticker and Eastern trading date, built only from stored detailed bars; bar_time is that date at 00:00 UTC. */
export function toDailyBars(bars: IntradayBar[]): IntradayBar[] {
  const days = new Map<string, IntradayBar[]>();
  for (const bar of bars) {
    const time = Date.parse(bar.bar_time);
    if (!Number.isFinite(time)) throw new Error("Invalid stored intraday timestamp");
    const key = `${bar.ticker}\u0000${easternDate(new Date(time))}`;
    days.set(key, [...(days.get(key) ?? []), bar]);
  }
  return [...days.entries()].map(([key, day]) => {
    const sorted = day.sort((a, b) => Date.parse(a.bar_time) - Date.parse(b.bar_time));
    return { ticker: sorted[0]!.ticker, bar_time: `${key.split("\u0000")[1]}T00:00:00.000Z`, open: sorted[0]!.open,
      high: Math.max(...sorted.map((b) => b.high)), low: Math.min(...sorted.map((b) => b.low)), close: sorted.at(-1)!.close,
      volume: sorted.reduce((sum, b) => sum + b.volume, 0) };
  }).sort((a, b) => a.bar_time.localeCompare(b.bar_time) || a.ticker.localeCompare(b.ticker));
}

export interface IntradayRetentionStore { writeAndVerify(bars: IntradayBar[], timeframe: IntradayTimeframe): Promise<number> }
/** Collection only writes and reads back. Nothing is deleted here: removal belongs to the verified Drive archive (intraday-archive.ts). */
export async function commitIntraday(store: IntradayRetentionStore, bars: IntradayBar[]) {
  return { verified: await store.writeAndVerify(bars, DETAIL_TIMEFRAME) };
}
