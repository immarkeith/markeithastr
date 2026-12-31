import { beginAttempt, failureReason, scheduledFor } from "../src/market-data/collection-attempts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import { AlpacaMarketDataClient } from "../src/market-data/alpaca";
import type { HoldingSnapshot } from "../src/market-data/intraday";
import { runIntraday, type IntradayOutcome as Outcome } from "../src/market-data/intraday-run";
function arg(name: string): string | undefined { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i+1] : undefined; }
function env(name: string): string { const value = process.env[name]; if (!value) throw new Error(`Missing ${name}`); return value; }
async function main(now: Date): Promise<Outcome> {
  const backfill = process.argv.includes("--backfill"), audit = process.argv.includes("--audit");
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
    } catch (error) { holdingsWarning = `Holdings file unusable (${error instanceof Error ? error.message : "unknown"}); holdings not added`; }
  }
  const monitoredPath = arg("monitored");
  const monitoredTickers = monitoredPath ? JSON.parse(await readFile(monitoredPath,"utf8")) as string[] : undefined;
  const client = new AlpacaMarketDataClient({ keyId:env("ALPACA_LIVE_KEY_ID"),secretKey:env("ALPACA_LIVE_SECRET_KEY"),tradingBaseUrl:process.env["ALPACA_LIVE_ENDPOINT"] ?? "https://api.alpaca.markets" });
  const write = process.argv.includes("--write");
  const session = arg("session");
  if (session && (!audit || !/^\d{4}-\d{2}-\d{2}$/.test(session))) throw new Error("--session needs --audit and a YYYY-MM-DD date");
  const { automaticGroups } = await import("./retention-screen");
  const { easternDate } = await import("../src/market-data/calendar");
  const budgetBytes = Number(arg("budget-bytes") ?? process.env["ASTR_STORAGE_BUDGET_BYTES"] ?? 430000000);
  return runIntraday({ now, client, write, backfill, audit, snapshots, holdingsWarning, automatic: await automaticGroups(easternDate(now)), budgetBytes,
    ...(session ? { session } : {}), ...(monitoredTickers ? { monitoredTickers } : {}) });
}
/** Every run that may write leaves one row in the private attempt log from the moment it starts, completed when it succeeds, fails or has nothing to do. */
async function run() {
  const now = arg("now") ? new Date(arg("now")!) : new Date(), started = new Date();
  let outcome: Outcome, finish: Awaited<ReturnType<typeof beginAttempt>> | null = null;
  if (process.argv.includes("--write") && process.env["SUPABASE_URL"]) try {
    const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");
    finish = await beginAttempt(supabaseAdmin as unknown as SupabaseClient, { source: process.argv.includes("--audit") ? "audit" : "intraday", trigger: process.env["ASTR_TRIGGER"] || "manual",
      scheduled_for: process.env["ASTR_DUE"] || scheduledFor(process.env["ASTR_SCHEDULE"], started), started_at: started.toISOString() }, "Fifteen-minute collection");
  } catch (error) { console.warn(`::warning::Collection attempt was not logged: ${failureReason(error)}`); }
  try { outcome = await main(now); }
  catch (error) {
    console.error(error instanceof Error ? error.message : "Intraday collection failed");
    outcome = { status: "failed", mode: "error", sessionDate: null, barsReceived: 0, barsSaved: 0, failure: failureReason(error) };
  }
  if (outcome.failure && outcome.mode !== "error") console.error(outcome.failure);
  if (outcome.status === "failed") process.exitCode = 1;
  await finish?.({ finished_at: new Date().toISOString(), status: outcome.status, mode: outcome.mode, session_date: outcome.sessionDate, bars_received: outcome.barsReceived, bars_saved: outcome.barsSaved, failure_reason: outcome.failure });
}
void run();
