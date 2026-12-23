import type { DailyBar, GapRecord } from "./types.js";
import type { MarketDataStore } from "./store.js";
import type { UnifiedHistory } from "./history.js";
import { addUtcDays, completedSessions } from "./calendar.js";
import type { AlpacaMarketDataClient } from "./alpaca.js";
import { validateBar } from "./bar-csv.js";
export interface AlternativeDailySource { name: string; getBar(ticker: string, date: string): Promise<DailyBar | null> }
/** Exact-date recovery: consult the unified view first; never equate no IEX trade with no exchange trading. */
export async function recoverDailyBar(history: Pick<UnifiedHistory,"getBars">, store: Pick<MarketDataStore,"upsertBars"|"upsertGaps">,
  client: AlpacaMarketDataClient, ticker: string, date: string, alternatives: AlternativeDailySource[] = [], now = new Date()) {
  const existing = (await history.getBars([ticker], date)).find((b) => b.bar_date === date);
  if (existing) return { status:"existing" as const, bar:existing, source:"unified_history", forcedHold:false };
  const calendar = completedSessions(await client.getCalendar(date,date), now);
  if (!calendar.some((s) => s.date === date)) return { status:"not_completed_session" as const, bar:null, source:null, forcedHold:false };
  const errors: string[] = [];
  const sources: AlternativeDailySource[] = [{ name:"alpaca_iex",getBar:async () => (await client.getDailyBars([ticker],date,addUtcDays(date,1))).find((b) => b.ticker === ticker && b.bar_date === date) ?? null },...alternatives];
  for (const source of sources) {
    let bar: DailyBar | null;
    try {
      bar = await source.getBar(ticker,date);
      if (!bar) continue;
      validateBar(bar);
      if (bar.ticker !== ticker || bar.bar_date !== date) throw new Error("Recovery source returned the wrong stock/date");
    } catch (error) { errors.push(`${source.name}: ${error instanceof Error ? error.message : String(error)}`); continue; }
    // Storage failures stop here: they are never recast as absent-price evidence.
    await store.upsertBars([bar]);
    await store.upsertGaps([gap("resolved",null)]);
    return { status:"recovered" as const,bar,source:source.name,forcedHold:false };
  }
  // Empty provider coverage remains internal evidence, not proof of delisting or an exit signal.
  await store.upsertGaps([gap(errors.length ? "error" : "verified_no_bar", errors.length ? errors.join("; ").slice(0,1000) : "No bar in checked sources; market-wide non-trading is not established")]);
  return { status:errors.length ? "unresolved_error" as const : "unavailable_in_checked_sources" as const,bar:null,source:null,forcedHold:true };
  function gap(status: GapRecord["status"], error: string|null): GapRecord {
    return { ticker,bar_date:date,status,attempts:1,last_attempt_at:now.toISOString(),resolved_at:status==="resolved" ? now.toISOString() : null,last_error:error };
  }
}
