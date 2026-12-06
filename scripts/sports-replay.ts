import { readFile } from "node:fs/promises";
import type { ReplayConfig } from "../src/sports-research/backtest-types";
import { runReplay } from "../src/sports-research/replay";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main(): Promise<void> {
  const file = arg("file") ?? "data/sports/backtest-v1.json";
  const config = JSON.parse(await readFile(file, "utf8")) as ReplayConfig;
  const { SportsMarketDataReader } = await import("../src/sports-research/market-store");
  const { SportsResearchStore } = await import("../src/sports-research/supabase-store");
  const store = new SportsResearchStore();
  const [storedEvents, storedRelationships] = await Promise.all([store.list("events"), store.list("relationships")]);
  for (const event of config.events) {
    const stored = storedEvents.find((record) => record.record_key === event.key);
    if (!stored) throw new Error(`Replay event is missing from cited history: ${event.key}`);
    if (stored.payload["occurred_date"] !== event.occurredDate || stored.payload["name"] !== event.name || stored.payload["league"] !== event.league || stored.payload["stage"] !== event.stage) throw new Error(`Replay event differs from cited history: ${event.key}`);
  }
  for (const candidate of config.candidates) {
    const relationship = storedRelationships.find((record) => record.record_key === candidate.relationshipKey);
    if (!relationship) throw new Error(`Candidate relationship is missing from cited history: ${candidate.relationshipKey}`);
    const announcedDate = relationship.payload["announced_date"] ?? relationship.payload["valid_from"];
    if (announcedDate !== candidate.relationshipAnnouncedDate) throw new Error(`Candidate announcement differs from cited history: ${candidate.key}`);
  }
  const tickers = [config.marketTicker, ...config.candidates.flatMap((candidate) => [candidate.ticker, ...candidate.peers])];
  const bars = await new SportsMarketDataReader().getBars(tickers, config.endDate);
  const result = runReplay(config, bars);
  const summary = { config: config.key, bars: bars.length, records: result.records.length, ...result.counts, written: false };
  if (!process.argv.includes("--write")) {
    console.log(JSON.stringify({ mode: "dry_run", ...summary }, null, 2));
    return;
  }
  const budget = Number(arg("budget-bytes"));
  if (!Number.isSafeInteger(budget) || budget <= 0) throw new Error("Writes require an explicit positive --budget-bytes");
  const written = await store.appendBatch(result.records, budget);
  console.log(JSON.stringify({ mode: "append_only", ...summary, written: true, appended: written.appended, unchanged: written.unchanged }, null, 2));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Sports replay failed");
  process.exitCode = 1;
});
