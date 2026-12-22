import { AlpacaMarketDataClient } from "../src/market-data/alpaca";
import { runCatchUp } from "../src/market-data/catch-up";
import { loadCollectionHolds } from "../src/market-data/collection-holds";
import { openHistory, archiveAwareStore } from "../src/market-data/history";
import { SupabaseMarketDataStore } from "../src/market-data/supabase-store";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main(): Promise<void> {
  const command = process.argv[2] ?? "verify";
  const store = new SupabaseMarketDataStore();

  if (command === "verify") {
    const baseline = await store.getBaseline();
    console.log(JSON.stringify({ verified: true, ...baseline }, null, 2));
    return;
  }

  if (command !== "catch-up" && command !== "daily") {
    throw new Error(`Unknown command: ${command}. Use verify, catch-up, or daily.`);
  }

  const client = new AlpacaMarketDataClient({
    keyId: requiredEnv("ALPACA_LIVE_KEY_ID"),
    secretKey: requiredEnv("ALPACA_LIVE_SECRET_KEY"),
    tradingBaseUrl: process.env["ALPACA_LIVE_ENDPOINT"] ?? "https://api.alpaca.markets",
  });
  const start = argument("start");
  const end = argument("end");
  const history = await openHistory({ includeDatabase: false });
  const result = await runCatchUp(client, archiveAwareStore(store, history), {
    mode: command, archiveLastDate: history.lastDate, approvalHolds: await loadCollectionHolds(),
    ...(start ? { start } : {}),
    ...(end ? { end } : {}),
  });
  console.log(JSON.stringify(result, null, 2));
  if (result.unresolvedGaps > 0) process.exitCode = 2;
}

/** Daily runs also leave one row in the private attempt log, so a run that never started is distinguishable from one that failed. */
async function logAttempt(started: Date, failure: string | null): Promise<void> {
  if (process.argv[2] !== "daily" || !process.env["SUPABASE_URL"]) return;
  try {
    const { failureReason, recordAttempt, scheduledFor } = await import("../src/market-data/collection-attempts");
    const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");
    await recordAttempt(supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient, {
      source: "daily", trigger: process.env["ASTR_TRIGGER"] || "manual", scheduled_for: scheduledFor(process.env["ASTR_SCHEDULE"], started),
      started_at: started.toISOString(), finished_at: new Date().toISOString(), status: failure ? "failed" : "success", mode: "daily",
      session_date: null, bars_received: null, bars_saved: null, failure_reason: failure ? failureReason(failure) : null,
    });
  } catch { console.warn("Collection attempt was not logged"); }
}
const started = new Date();
main().then(() => logAttempt(started, process.exitCode === 2 ? "Unresolved gaps remain after the daily sync" : null)).catch(async (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(JSON.stringify({ verified: false, error: message }));
  process.exitCode = 1;
  await logAttempt(started, message);
});
