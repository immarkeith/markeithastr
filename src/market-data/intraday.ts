import { easternDate, easternDateTimeToUtc, completedSessions, addUtcDays } from "./calendar";
import type { AlpacaMarketDataClient } from "./alpaca";
import { chunks } from "./gaps";
import type { IntradayBar, IntradayTimeframe } from "./types";

export interface HoldingSnapshot { researcher: string; runKey: string; asOf: string; holdings: Array<{ ticker: string; entryDate: string; exitDate: string | null; status: "open" | "closed" | "unresolved" }> }
export const CORE_MARKET_TICKERS = ["SPY", "QQQ", "DIA"];
export function intradayCutoff(now: Date): Date {
  if (!Number.isFinite(now.getTime())) throw new Error("Invalid intraday clock");
  const cutoff = new Date(now);
  const day = cutoff.getUTCDate();
  cutoff.setUTCDate(1); cutoff.setUTCMonth(cutoff.getUTCMonth() - 3);
  const lastDay = new Date(Date.UTC(cutoff.getUTCFullYear(), cutoff.getUTCMonth() + 1, 0)).getUTCDate();
  cutoff.setUTCDate(Math.min(day, lastDay));
  return cutoff;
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
export function requiresIntradayBackfill(latest5m: string | null, latest1h: string | null, completedDate: string): boolean {
  for (const value of [latest5m, latest1h]) {
    if (!value) return true;
    if (!Number.isFinite(Date.parse(value))) throw new Error("Invalid stored intraday coverage timestamp");
    if (easternDate(new Date(value)) < completedDate) return true;
  }
  return false;
}

export interface IntradayPlan { now: Date; snapshots?: HoldingSnapshot[]; monitoredTickers?: string[]; backfill?: boolean }
export async function collectIntraday(client: AlpacaMarketDataClient, plan: IntradayPlan) {
  const now = plan.now, today = easternDate(now);
  const sessions = await client.getCalendar(addUtcDays(today, -14), today);
  const session = sessions.find((s) => s.date === today);
  const inSession = Boolean(session && now >= easternDateTimeToUtc(session.date, session.open) && now <= easternDateTimeToUtc(session.date, session.close));
  if (!plan.backfill && !inSession) return { mode: "outside_regular_session", bars5m: [] as IntradayBar[], bars1h: [] as IntradayBar[], tickers: [] as string[], asOf: null };
  const asOf = completedSessions(sessions, now).at(-1)?.date;
  if (!asOf) throw new Error("No completed session available to validate holding snapshots");
  const tickers = selectIntradayTickers(plan.snapshots ?? [], asOf, plan.monitoredTickers);
  const cutoff = intradayCutoff(now);
  const fetchBars = async (timeframe: IntradayTimeframe): Promise<IntradayBar[]> => {
    const minutes = timeframe === "5Min" ? 5 : 60;
    // Delay one full interval: never store a still-forming OHLC bar.
    const terminal = new Date(Math.floor(now.getTime() / (minutes * 60_000)) * minutes * 60_000);
    const start = plan.backfill ? cutoff : new Date(now.getTime() - 2 * 86_400_000);
    const output = new Map<string, IntradayBar>();
    for (const batch of chunks(tickers, 100)) {
      const bars = await client.getIntradayBars(batch, timeframe, start.toISOString(), terminal.toISOString());
      for (const bar of bars) {
        const time = Date.parse(bar.bar_time);
        if (time < cutoff.getTime() || time + minutes * 60_000 > terminal.getTime()) continue;
        // Backfill gets the full calendar below, so holiday and pre/postmarket bars never slip in.
        output.set(`${bar.ticker}\u0000${bar.bar_time}`, { ...bar, bar_time: new Date(time).toISOString() });
      }
    }
    const calendar = plan.backfill ? await client.getCalendar(easternDate(cutoff), today) : sessions;
    const valid = new Map(calendar.map((s) => [s.date, { open: easternDateTimeToUtc(s.date, s.open).getTime(), close: easternDateTimeToUtc(s.date, s.close).getTime() }]));
    return [...output.values()].filter((bar) => {
      const time = Date.parse(bar.bar_time), market = valid.get(easternDate(new Date(time)));
      return market && time + minutes * 60_000 > market.open && time < market.close;
    });
  };
  const bars5m = await fetchBars("5Min"), bars1h = await fetchBars("1Hour");
  return { mode: "completed_interval_collection", bars5m, bars1h, tickers, asOf };
}
export interface VerifiedIntradaySink { writeAndVerify(bars: IntradayBar[], timeframe: IntradayTimeframe): Promise<number>; pruneBefore(timeframe: IntradayTimeframe, cutoff: string): Promise<number> }
export async function commitIntraday(sink: VerifiedIntradaySink, bars5m: IntradayBar[], bars1h: IntradayBar[], now: Date) {
  // Verify both resolutions first. No prune if either verification fails, and never prune an empty resolution.
  const verified5m = await sink.writeAndVerify(bars5m, "5Min");
  const verified1h = await sink.writeAndVerify(bars1h, "1Hour");
  const cutoff = intradayCutoff(now).toISOString();
  const pruned5m = verified5m ? await sink.pruneBefore("5Min", cutoff) : 0;
  const pruned1h = verified1h ? await sink.pruneBefore("1Hour", cutoff) : 0;
  return { verified5m, verified1h, pruned5m, pruned1h, cutoff };
}
