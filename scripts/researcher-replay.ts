import { readFile } from "node:fs/promises";
import { easternDate } from "../src/market-data/calendar";
import { openHistory } from "../src/market-data/history";
import { loadHistoryMarket } from "../src/researchers/market";
import { RESEARCHERS } from "../src/researchers/registry";
import type { ResearchTrade } from "../src/researchers/curve";
import type { Observe } from "../src/researchers/universal/audits";
import { regimeByDate } from "../src/researchers/universal/regime";
import { floorsFromFile, type FloorFile, type StockFloor } from "../src/researchers/universal/discovery";
import type { ContinuousConfig } from "../src/sports-research/continuous/types";
import { runContinuousReplay } from "../src/sports-research/continuous/replay";
import { sportsDecisions, sportsReviewTrades } from "../src/sports-research/continuous/decisions";
import { loadVersions } from "./researcher-review";

// Shared by the daily and weekend reviews: opens the saved versions and the price history once, and re-runs one frozen
// version while listening to its decisions. Paper only; it reads prices and writes nothing.
export const arg = (name: string): string | undefined => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
export const floorPath = (department: string) => `data/research/discovery/${department}.json`;

export async function openResearch() {
  const saved = await loadVersions();
  const history = await openHistory({ includeDatabase: !process.argv.includes("--archive-only") });
  const market = await loadHistoryMarket(history, "SPY", arg("end") ?? easternDate(new Date()));
  const spy = market.series[market.tickers.indexOf("SPY")]!;
  const sports = JSON.parse(await readFile("data/sports/continuous-v1.json", "utf8")) as ContinuousConfig;
  return { ...saved, history, market, asOf: market.sessions.at(-1)!, today: market.sessions.length - 1, moods: regimeByDate(market.sessions, Array.from(spy.c)), sports };
}
export type Research = Awaited<ReturnType<typeof openResearch>>;

export async function replayVersion(r: Research, version: { id: string; key: string }, observe: Observe): Promise<{ trades: Array<ResearchTrade & { tag?: string }>; universe: readonly string[] | null }> {
  if (version.id === "sports") {
    if (r.sports.key !== version.key) throw new Error("The Sports settings file does not belong to the saved Sports run");
    const universe = r.sports.universe.map((m) => m.ticker);
    const run = runContinuousReplay({ ...r.sports, endDate: r.asOf }, await r.history.getBars([r.sports.marketTicker, ...universe], r.asOf));
    for (const d of sportsDecisions(run.records)) observe(d);
    return { trades: sportsReviewTrades(run.trades, r.sports.slippagePerSide), universe };
  }
  const def = RESEARCHERS[version.id];
  if (!def || def.key !== version.key) throw new Error(`${version.id} is listed on the site but is not the same run in the researcher list`);
  return { trades: def.run(r.market, observe).trades, universe: def.universe };
}

/** Floors a department's stocks earned at the last weekend review. They were learned from earlier prices only, so using them on later days looks at nothing ahead. */
export async function savedFloors(department: string, asOf: string): Promise<{ floors: Map<string, StockFloor>; learnedThrough: string } | null> {
  const text = await readFile(floorPath(department), "utf8").catch(() => null);
  if (!text) return null;
  const file = JSON.parse(text) as FloorFile;
  return file.learnedThrough < asOf ? { floors: floorsFromFile(file), learnedThrough: file.learnedThrough } : null;
}
