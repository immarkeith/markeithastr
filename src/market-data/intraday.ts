import { easternDate, easternDateTimeToUtc, completedSessions, addUtcDays } from "./calendar";
import type { AlpacaMarketDataClient } from "./alpaca";
import { chunks } from "./gaps";
import { barKey, type IntradayBar, type IntradayTimeframe } from "./types";

export interface HoldingSnapshot { researcher: string; runKey: string; asOf: string; holdings: Array<{ ticker: string; entryDate: string; exitDate: string | null; status: "open" | "closed" | "unresolved" }> }
export const CORE_MARKET_TICKERS = ["SPY", "QQQ", "DIA"];
export const FIVE_MINUTE_RETENTION_DAYS = 90, HOURLY_RETENTION_DAYS = 365;
const HOUR_MS = 3_600_000, DAY_MS = 86_400_000;
/** Five-minute bars live for 90 days; ageing is time-based, independent of market hours. */
export function intradayCutoff(now: Date): Date {
  if (!Number.isFinite(now.getTime())) throw new Error("Invalid intraday clock");
  return new Date(now.getTime() - FIVE_MINUTE_RETENTION_DAYS * DAY_MS);
}
/** Only whole hour blocks age out: every block ending at or before this instant is fully 90 days old. */
export function consolidationBoundary(now: Date): Date { return new Date(Math.floor(intradayCutoff(now).getTime() / HOUR_MS) * HOUR_MS); }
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

export interface IntradayPlan { now: Date; snapshots?: HoldingSnapshot[]; monitoredTickers?: string[]; backfill?: boolean; fallbackToCore?: boolean }
/** Only five-minute bars are pulled; hourly bars are built later from stored five-minute bars as they age. */
export async function collectIntraday(client: AlpacaMarketDataClient, plan: IntradayPlan) {
  const now = plan.now, today = easternDate(now);
  const sessions = await client.getCalendar(addUtcDays(today, -14), today);
  const session = sessions.find((s) => s.date === today);
  const inSession = Boolean(session && now >= easternDateTimeToUtc(session.date, session.open) && now <= easternDateTimeToUtc(session.date, session.close));
  if (!plan.backfill && !inSession) return { mode: "outside_regular_session", bars5m: [] as IntradayBar[], tickers: [] as string[], asOf: null, holdingsWarning: null as string | null };
  const asOf = completedSessions(sessions, now).at(-1)?.date;
  if (!asOf) throw new Error("No completed session available to validate holding snapshots");
  let tickers: string[], holdingsWarning: string | null = null;
  try { tickers = selectIntradayTickers(plan.snapshots ?? [], asOf, plan.monitoredTickers); }
  catch (error) {
    // Self-healing: an unusable holdings list must not stop market collection, and stale holdings are never treated as current.
    if (!plan.fallbackToCore) throw error;
    holdingsWarning = error instanceof Error ? error.message : "Unusable holding snapshots";
    tickers = selectIntradayTickers([], asOf, plan.monitoredTickers);
  }
  // Start at a whole hour so the oldest stored block is never a fragment.
  const cutoff = new Date(Math.ceil(intradayCutoff(now).getTime() / HOUR_MS) * HOUR_MS);
  // Delay one full interval: never store a still-forming OHLC bar.
  const terminal = new Date(Math.floor(now.getTime() / 300_000) * 300_000);
  const start = plan.backfill ? cutoff : new Date(now.getTime() - 2 * DAY_MS);
  const output = new Map<string, IntradayBar>();
  for (const batch of chunks(tickers, 100)) {
    for (const bar of await client.getIntradayBars(batch, "5Min", start.toISOString(), terminal.toISOString())) {
      const time = Date.parse(bar.bar_time);
      if (time < cutoff.getTime() || time + 300_000 > terminal.getTime()) continue;
      output.set(`${bar.ticker}\u0000${bar.bar_time}`, { ...bar, bar_time: new Date(time).toISOString() });
    }
  }
  // Backfill gets the full calendar, so holiday and pre/postmarket bars never slip in.
  const calendar = plan.backfill ? await client.getCalendar(easternDate(cutoff), today) : sessions;
  const valid = new Map(calendar.map((s) => [s.date, { open: easternDateTimeToUtc(s.date, s.open).getTime(), close: easternDateTimeToUtc(s.date, s.close).getTime() }]));
  const bars5m = [...output.values()].filter((bar) => {
    const time = Date.parse(bar.bar_time), market = valid.get(easternDate(new Date(time)));
    return market && time + 300_000 > market.open && time < market.close;
  });
  return { mode: "completed_interval_collection", bars5m, tickers, asOf, holdingsWarning };
}

/** One hourly bar per ticker and UTC clock hour, built only from stored five-minute bars. */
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

export interface IntradayRetentionStore {
  writeAndVerify(bars: IntradayBar[], timeframe: IntradayTimeframe): Promise<number>;
  /** Every stored bar strictly before the instant. */
  readBefore(timeframe: IntradayTimeframe, before: string): Promise<IntradayBar[]>;
  /** Deletes [start, end) for the given tickers (all tickers when omitted); returns the deleted count. */
  deleteRange(timeframe: IntradayTimeframe, start: string | null, end: string, tickers?: string[]): Promise<number>;
  /** Keys (`barKey`) of permanent daily records that exist for these ticker/date pairs. */
  dailyKeys(pairs: Array<{ ticker: string; date: string }>): Promise<Set<string>>;
}
export interface RetentionResult { boundary: string; consolidated5m: number; hourlyWritten: number; deleted5m: number; yearCutoff: string; deleted1h: number; hourlyAwaitingDaily: number }
/**
 * Progressive ageing. A five-minute bar is removed only after its whole hour block is 90 days old and the hourly bar
 * built from it has been written and read back. An hourly bar is removed only after its whole session is a year old
 * and its permanent daily record is confirmed. Daily bars are never touched and nothing is synthesized.
 */
export async function ageIntraday(store: IntradayRetentionStore, now: Date): Promise<RetentionResult> {
  const boundary = consolidationBoundary(now).toISOString();
  const expired = await store.readBefore("5Min", boundary);
  let hourlyWritten = 0, deleted5m = 0;
  if (expired.length) {
    const hourly = toHourlyBars(expired);
    hourlyWritten = await store.writeAndVerify(hourly, "1Hour");
    if (hourlyWritten !== hourly.length) throw new Error("Hourly consolidation was not fully verified; five-minute bars retained");
    deleted5m = await store.deleteRange("5Min", null, boundary);
    if (deleted5m !== expired.length) throw new Error("Five-minute deletion count differs from the consolidated count");
  }
  const yearCutoff = new Date(now.getTime() - HOURLY_RETENTION_DAYS * DAY_MS);
  const old = await store.readBefore("1Hour", yearCutoff.toISOString());
  const sessions = new Map<string, Set<string>>();
  for (const bar of old) {
    const date = easternDate(new Date(bar.bar_time));
    // 16:00 Eastern is the latest possible regular close, so the whole trading day is a year old.
    if (easternDateTimeToUtc(date, "16:00").getTime() > yearCutoff.getTime()) continue;
    sessions.set(date, (sessions.get(date) ?? new Set()).add(bar.ticker));
  }
  const pairs = [...sessions].flatMap(([date, tickers]) => [...tickers].map((ticker) => ({ ticker, date })));
  const confirmed = pairs.length ? await store.dailyKeys(pairs) : new Set<string>();
  let deleted1h = 0, hourlyAwaitingDaily = 0;
  for (const [date, tickers] of sessions) {
    const ready = [...tickers].filter((ticker) => confirmed.has(barKey(ticker, date)));
    hourlyAwaitingDaily += tickers.size - ready.length;
    if (!ready.length) continue;
    deleted1h += await store.deleteRange("1Hour", easternDateTimeToUtc(date, "00:00").toISOString(), easternDateTimeToUtc(addUtcDays(date, 1), "00:00").toISOString(), ready);
  }
  return { boundary, consolidated5m: expired.length, hourlyWritten, deleted5m, yearCutoff: yearCutoff.toISOString(), deleted1h, hourlyAwaitingDaily };
}
/** A failed write stops before ageing; ageing itself still runs with no new bars because it verifies its own replacements. */
export async function commitIntraday(store: IntradayRetentionStore, bars5m: IntradayBar[], now: Date) {
  const verified5m = await store.writeAndVerify(bars5m, "5Min");
  return { verified5m, ...await ageIntraday(store, now) };
}
