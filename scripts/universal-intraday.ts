import { readFile } from "node:fs/promises";
import { AlpacaMarketDataClient } from "../src/market-data/alpaca";
import { collectIntraday, commitIntraday, requiresIntradayBackfill, type HoldingSnapshot } from "../src/market-data/intraday";
function arg(name: string): string | undefined { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i+1] : undefined; }
function env(name: string): string { const value = process.env[name]; if (!value) throw new Error(`Missing ${name}`); return value; }
async function main() {
  const now = arg("now") ? new Date(arg("now")!) : new Date();
  const snapshotPath = arg("holdings") ?? process.env["ASTR_HOLDING_SNAPSHOTS_FILE"];
  const snapshots = snapshotPath ? JSON.parse(await readFile(snapshotPath,"utf8")) as HoldingSnapshot[] : [];
  if (snapshotPath) {
    const { RESEARCHERS } = await import("../src/researchers/registry");
    const expected = [...Object.keys(RESEARCHERS), "sports"];
    if (!Array.isArray(snapshots) || snapshots.length !== expected.length || expected.some((id) => !snapshots.some((s) => s.researcher === id))) throw new Error("Holding snapshots must include every configured researcher/version, including Sports");
  }
  const monitoredPath = arg("monitored");
  const monitoredTickers = monitoredPath ? JSON.parse(await readFile(monitoredPath,"utf8")) as string[] : undefined;
  const client = new AlpacaMarketDataClient({ keyId:env("ALPACA_LIVE_KEY_ID"),secretKey:env("ALPACA_LIVE_SECRET_KEY"),tradingBaseUrl:process.env["ALPACA_LIVE_ENDPOINT"] ?? "https://api.alpaca.markets" });
  let result = await collectIntraday(client,{ now,snapshots,...(monitoredTickers ? { monitoredTickers } : {}),backfill:process.argv.includes("--backfill") });
  let initialBackfill = false;
  if (process.argv.includes("--write") && result.mode !== "outside_regular_session" && !process.argv.includes("--backfill")) {
    const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");
    const [five, hour] = await Promise.all([
      supabaseAdmin.from("intraday_bars_5m").select("bar_time").order("bar_time", { ascending: false }).limit(1),
      supabaseAdmin.from("intraday_bars_1h").select("bar_time").order("bar_time", { ascending: false }).limit(1),
    ]);
    if (five.error || hour.error) throw new Error("Cannot verify initial intraday coverage; collection paused");
    if (requiresIntradayBackfill(five.data[0]?.bar_time ?? null, hour.data[0]?.bar_time ?? null, result.asOf!)) {
      initialBackfill = true;
      result = await collectIntraday(client, { now, snapshots, ...(monitoredTickers ? { monitoredTickers } : {}), backfill: true });
    }
  }
  const summary = { mode:result.mode,asOf:result.asOf,tickers:result.tickers,received5m:result.bars5m.length,received1h:result.bars1h.length,holdingSources:snapshots.length,initialBackfill };
  if (!process.argv.includes("--write") || result.mode === "outside_regular_session") { console.log(JSON.stringify({ ...summary,written:false },null,2)); return; }
  const budget = Number(arg("budget-bytes") ?? process.env["ASTR_STORAGE_BUDGET_BYTES"] ?? 350000000);
  if (!Number.isSafeInteger(budget) || budget <= 0 || budget > 450000000) throw new Error("Storage budget must leave free-tier headroom (at most 450000000 bytes)");
  const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");
  const report = await supabaseAdmin.rpc("sports_storage_report");
  if (report.error) throw new Error(`Cannot verify storage budget: ${report.error.message}`);
  const bytes = Number((report.data as { database_bytes?: number } | null)?.database_bytes);
  if (!Number.isFinite(bytes) || bytes + (result.bars5m.length+result.bars1h.length)*512 >= budget) throw new Error("Storage budget reached; no writes or pruning performed");
  const { UniversalIntradayStore } = await import("../src/market-data/intraday-store");
  const stored = await commitIntraday(new UniversalIntradayStore(),result.bars5m,result.bars1h,now);
  console.log(JSON.stringify({ ...summary,written:true,...stored },null,2));
}
main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Intraday collection failed"); process.exitCode=1; });
