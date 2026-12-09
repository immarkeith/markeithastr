import { readFile } from "node:fs/promises";
import { easternDate, easternDateTimeToUtc } from "../src/market-data/calendar";
import { chunks } from "../src/market-data/gaps";
import type { IntradayBar, IntradayTimeframe } from "../src/market-data/types";

interface Targets { fiveMinuteTickers: string[]; hourlyTickers: string[] }
function arg(name: string): string | undefined { const index = process.argv.indexOf(`--${name}`); return index >= 0 ? process.argv[index + 1] : undefined; }
function requiredEnv(name: string): string { const value = process.env[name]; if (!value) throw new Error(`Missing required environment variable: ${name}`); return value; }

async function main(): Promise<void> {
  const targets = JSON.parse(await readFile(arg("targets") ?? "data/sports/intraday-targets-v1.json", "utf8")) as Targets;
  const backfill = process.argv.includes("--backfill");
  const now = arg("now") ? new Date(arg("now")!) : new Date();
  if (Number.isNaN(now.getTime())) throw new Error("Invalid --now timestamp");
  const { AlpacaMarketDataClient } = await import("../src/market-data/alpaca");
  const client = new AlpacaMarketDataClient({ keyId: requiredEnv("ALPACA_LIVE_KEY_ID"), secretKey: requiredEnv("ALPACA_LIVE_SECRET_KEY"), tradingBaseUrl: process.env["ALPACA_LIVE_ENDPOINT"] ?? "https://api.alpaca.markets" });
  if (!backfill) {
    const date = easternDate(now);
    const sessions = await client.getCalendar(date, date);
    const session = sessions[0];
    if (!session || now < easternDateTimeToUtc(session.date, session.open) || now > easternDateTimeToUtc(session.date, session.close)) {
      console.log(JSON.stringify({ mode: "outside_regular_session", date, barsWritten: 0 }));
      return;
    }
  }
  const fetchBars = async (tickers: string[], timeframe: IntradayTimeframe, lookbackMs: number): Promise<IntradayBar[]> => {
    const start = new Date(now.getTime() - lookbackMs).toISOString(), end = now.toISOString();
    const output: IntradayBar[] = [];
    for (const batch of chunks([...new Set(tickers)].sort(), 100)) output.push(...await client.getIntradayBars(batch, timeframe, start, end));
    return output;
  };
  const bars5m = await fetchBars(targets.fiveMinuteTickers, "5Min", backfill ? 7 * 86_400_000 : 6 * 3_600_000);
  const bars1h = await fetchBars(targets.hourlyTickers, "1Hour", backfill ? 30 * 86_400_000 : 2 * 86_400_000);
  if (!process.argv.includes("--write")) {
    console.log(JSON.stringify({ mode: "provider_dry_run", backfill, bars5m: bars5m.length, bars1h: bars1h.length, tickers5m: targets.fiveMinuteTickers, tickers1h: targets.hourlyTickers, barsWritten: 0 }, null, 2));
    return;
  }
  const budget = Number(arg("budget-bytes"));
  if (!Number.isSafeInteger(budget) || budget <= 0) throw new Error("Writes require an explicit positive --budget-bytes");
  const [{ SportsResearchStore }, { SupabaseIntradayStore }] = await Promise.all([import("../src/sports-research/supabase-store"), import("../src/sports-research/intraday-store")]);
  const report = await new SportsResearchStore().report();
  const estimatedBytes = (bars5m.length + bars1h.length) * 256;
  if (report.database_bytes + estimatedBytes >= budget) throw new Error("Intraday sync paused at the conservative storage estimate; no data was pruned");
  const result = await new SupabaseIntradayStore().syncVerified(bars5m, bars1h, now);
  console.log(JSON.stringify({ mode: "verified_then_pruned", backfill, received5m: bars5m.length, received1h: bars1h.length, ...result }, null, 2));
}
main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Targeted intraday sync failed"); process.exitCode = 1; });
