import { readFile, writeFile } from "node:fs/promises";
import { addUtcDays } from "../src/market-data/calendar";
import type { ContinuousConfig } from "../src/sports-research/continuous/types";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main(): Promise<void> {
  const file = arg("file") ?? "data/sports/continuous-v1.json";
  const config = JSON.parse(await readFile(file, "utf8")) as ContinuousConfig;
  const { SportsMarketDataReader } = await import("../src/sports-research/market-store");
  const { runContinuousReplay } = await import("../src/sports-research/continuous/replay");
  const tickers = [config.marketTicker, ...config.universe.map((member) => member.ticker)];
  const bars = await new SportsMarketDataReader().getBars(tickers, config.endDate);
  const result = runContinuousReplay(config, bars);
  const cutoff5m = addUtcDays(config.endDate, -7), cutoff1h = addUtcDays(config.endDate, -30);
  const activeSince = (entry: string, exit: string | null, cutoff: string) => entry <= config.endDate && (exit === null || exit >= cutoff);
  const targets = {
    key: `${config.key}:intraday-targets`, methodologyVersion: config.methodologyVersion, asOf: config.endDate,
    fiveMinuteTickers: [...new Set(result.trades.filter((trade) => trade.missingBarDates.length === 0 && activeSince(trade.entryDate, trade.exitDate, cutoff5m)).map((trade) => trade.ticker))].sort(),
    hourlyTickers: [...new Set(result.trades.filter((trade) => trade.missingBarDates.length === 0 && activeSince(trade.entryDate, trade.exitDate, cutoff1h)).map((trade) => trade.ticker))].sort(),
    selection: "Only hypothetical stocks held during the respective rolling windows; no whole-universe intraday archive.",
  };
  const targetsOut = arg("targets-out");
  if (targetsOut) await writeFile(targetsOut, `${JSON.stringify(targets, null, 2)}\n`);
  const tradesOut = arg("trades-out");
  if (tradesOut) await writeFile(tradesOut, `${JSON.stringify(result.trades, null, 2)}\n`);
  const summary = { config: config.key, bars: bars.length, records: result.records.length, sessions: result.sessions, missingUniverse: result.missingUniverse, metrics: result.metrics, bySetup: result.bySetup, targets, written: false };
  if (!process.argv.includes("--write")) {
    console.log(JSON.stringify({ mode: "dry_run", ...summary }, null, 2));
    return;
  }
  const budget = Number(arg("budget-bytes"));
  if (!Number.isSafeInteger(budget) || budget <= 0) throw new Error("Writes require an explicit positive --budget-bytes");
  const { SportsResearchStore } = await import("../src/sports-research/supabase-store");
  const written = await new SportsResearchStore().appendBatch(result.records, budget);
  console.log(JSON.stringify({ mode: "append_only", ...summary, written: true, appended: written.appended, unchanged: written.unchanged }, null, 2));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Continuous Sports replay failed");
  process.exitCode = 1;
});
