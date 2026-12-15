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

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(JSON.stringify({ verified: false, error: message }));
  process.exitCode = 1;
});
