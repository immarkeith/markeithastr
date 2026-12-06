import { readFile } from "node:fs/promises";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

async function main(): Promise<void> {
  const file = arg("file") ?? "data/sports/research-universe-v1.json";
  const seed = JSON.parse(await readFile(file, "utf8")) as { key: string; reason: string; tickers: string[] };
  if (!seed.key || !seed.reason || !Array.isArray(seed.tickers) || seed.tickers.length === 0 || seed.tickers.some((ticker) => !/^[A-Z][A-Z0-9.-]{0,14}$/.test(ticker))) throw new Error("Invalid reviewed universe addition file");
  const start = arg("start"), end = arg("end");
  if (!start || !end) throw new Error("Supply bounded --start and --end dates");
  if (!process.argv.includes("--write")) {
    console.log(JSON.stringify({ mode: "validation_only", ...seed, start, end, bars_written: 0 }, null, 2));
    return;
  }
  const { AlpacaMarketDataClient } = await import("../src/market-data/alpaca");
  const { runCatchUp } = await import("../src/market-data/catch-up");
  const { SupabaseMarketDataStore } = await import("../src/market-data/supabase-store");
  const client = new AlpacaMarketDataClient({
    keyId: requiredEnv("ALPACA_LIVE_KEY_ID"), secretKey: requiredEnv("ALPACA_LIVE_SECRET_KEY"),
    tradingBaseUrl: process.env["ALPACA_LIVE_ENDPOINT"] ?? "https://api.alpaca.markets",
  });
  const result = await runCatchUp(client, new SupabaseMarketDataStore(), { mode: "catch-up", start, end, additionalTickers: seed.tickers, onlyAdditionalTickers: true });
  console.log(JSON.stringify(result, null, 2));
  if (result.unresolvedGaps > 0) process.exitCode = 2;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Universe sync failed");
  process.exitCode = 1;
});
