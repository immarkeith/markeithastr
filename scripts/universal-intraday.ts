import { readFile } from "node:fs/promises";
import { AlpacaMarketDataClient } from "../src/market-data/alpaca";
import { collectIntraday, commitIntraday, requiresIntradayBackfill, type HoldingSnapshot } from "../src/market-data/intraday";
function arg(name: string): string | undefined { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i+1] : undefined; }
function env(name: string): string { const value = process.env[name]; if (!value) throw new Error(`Missing ${name}`); return value; }
async function main() {
  const now = arg("now") ? new Date(arg("now")!) : new Date();
  const write = process.argv.includes("--write"), backfill = process.argv.includes("--backfill");
  const snapshotPath = arg("holdings") ?? process.env["ASTR_HOLDING_SNAPSHOTS_FILE"];
  // Self-healing: a missing, incomplete or out-of-date holdings file never stops collection; the market ETFs are still pulled.
  let snapshots: HoldingSnapshot[] = [], holdingsWarning: string | null = null;
  if (snapshotPath) {
    try {
      const parsed = JSON.parse(await readFile(snapshotPath,"utf8")) as HoldingSnapshot[];
      const { RESEARCHERS } = await import("../src/researchers/registry");
      const expected = [...Object.keys(RESEARCHERS), "sports"];
      if (!Array.isArray(parsed) || parsed.length !== expected.length || expected.some((id) => !parsed.some((s) => s.researcher === id))) throw new Error("Holding snapshots must include every configured researcher/version, including Sports");
      snapshots = parsed;
    } catch (error) { holdingsWarning = `Holdings file unusable (${error instanceof Error ? error.message : "unknown"}); collecting market ETFs only`; }
  }
  const monitoredPath = arg("monitored");
  const monitoredTickers = monitoredPath ? JSON.parse(await readFile(monitoredPath,"utf8")) as string[] : undefined;
  const client = new AlpacaMarketDataClient({ keyId:env("ALPACA_LIVE_KEY_ID"),secretKey:env("ALPACA_LIVE_SECRET_KEY"),tradingBaseUrl:process.env["ALPACA_LIVE_ENDPOINT"] ?? "https://api.alpaca.markets" });
  const plan = { now, snapshots, fallbackToCore: true, ...(monitoredTickers ? { monitoredTickers } : {}) };
  let result = await collectIntraday(client,{ ...plan, backfill });
  let initialBackfill = false;
  // --forward-only: scheduled runs collect the recent two days and leave older missed sessions for an owner-approved --backfill.
  if (write && result.mode !== "outside_regular_session" && !backfill && !process.argv.includes("--forward-only")) {
    const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");
    const five = await supabaseAdmin.from("intraday_bars_5m").select("bar_time").order("bar_time", { ascending: false }).limit(1);
    if (five.error) throw new Error("Cannot verify initial intraday coverage; collection paused");
    if (requiresIntradayBackfill(five.data[0]?.bar_time ?? null, result.asOf!)) {
      initialBackfill = true;
      result = await collectIntraday(client, { ...plan, backfill: true });
    }
  }
  holdingsWarning ??= result.holdingsWarning ? `${result.holdingsWarning}; collecting market ETFs only` : null;
  if (holdingsWarning) console.warn(holdingsWarning);
  const summary = { mode:result.mode,asOf:result.asOf,tickers:result.tickers,received5m:result.bars5m.length,holdingSources:holdingsWarning ? 0 : snapshots.length,holdingsWarning,initialBackfill };
  if (!write) { console.log(JSON.stringify({ ...summary,written:false },null,2)); return; }
  const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");
  if (result.bars5m.length) {
    const budget = Number(arg("budget-bytes") ?? process.env["ASTR_STORAGE_BUDGET_BYTES"] ?? 350000000);
    if (!Number.isSafeInteger(budget) || budget <= 0 || budget > 450000000) throw new Error("Storage budget must leave free-tier headroom (at most 450000000 bytes)");
    const report = await supabaseAdmin.rpc("sports_storage_report");
    if (report.error) throw new Error(`Cannot verify storage budget: ${report.error.message}`);
    const bytes = Number((report.data as { database_bytes?: number } | null)?.database_bytes);
    if (!Number.isFinite(bytes) || bytes + result.bars5m.length*512 >= budget) throw new Error("Storage budget reached; no writes or pruning performed");
  }
  const { UniversalIntradayStore } = await import("../src/market-data/intraday-store");
  // Ageing runs on every write run, in or out of market hours; the Drive archive is opened only if a year-old day is not in the database.
  const store = new UniversalIntradayStore(supabaseAdmin, async (start, end, tickers) => {
    const { openHistory } = await import("../src/market-data/history");
    return (await openHistory({ includeDatabase: false })).archiveKeys(start, end, tickers);
  });
  const stored = await commitIntraday(store,result.bars5m,now);
  console.log(JSON.stringify({ ...summary,written:true,...stored },null,2));
}
main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Intraday collection failed"); process.exitCode=1; });
