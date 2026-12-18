import { readFile } from "node:fs/promises";
import { easternDate } from "../src/market-data/calendar";
import { openHistory } from "../src/market-data/history";
import { loadHistoryMarket } from "../src/researchers/market";
import { BYOB_UNIVERSE } from "../src/researchers/byob/byob";
import { CE_UNIVERSE } from "../src/researchers/consumer-entertainment/ce";
import { CORE_MARKET_TICKERS } from "../src/market-data/intraday";
import { RETENTION_RULES, baselineAt, dayAt, estimateDetailBytes, return63, screenReasons, updateRetention, waterfall, type ScreenGroup, type UniverseRow } from "../src/market-data/retention-screen";
function arg(name: string): string | undefined { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; }
/** Owner-guaranteed names: kept at fifteen-minute resolution without passing any score. */
export async function automaticGroups(date: string): Promise<Partial<Record<ScreenGroup, string[]>>> {
  const sports = JSON.parse(await readFile("data/sports/continuous-v1.json", "utf8")) as { universe: Array<{ ticker: string; eligibleFrom: string; eligibleTo: string | null }> };
  return { byob: [...BYOB_UNIVERSE], sports: sports.universe.filter((t) => t.eligibleFrom <= date && (t.eligibleTo === null || t.eligibleTo >= date)).map((t) => t.ticker),
    "consumer-entertainment": [...CE_UNIVERSE], market: [...CORE_MARKET_TICKERS] };
}
async function main() {
  const write = process.argv.includes("--write");
  const history = await openHistory({ includeDatabase: !process.argv.includes("--archive-only") });
  const market = await loadHistoryMarket(history, "SPY", arg("end") ?? easternDate(new Date()));
  const i = market.sessions.length - 1, date = market.sessions[i]!;
  const spy = market.series[market.tickers.indexOf("SPY")]!;
  const groups: Partial<Record<ScreenGroup, Set<string>>> = {}, qualified = new Map<string, ScreenGroup[]>(), baselines = new Map<string, UniverseRow["baseline"]>();
  const mark = (ticker: string, group: ScreenGroup) => { (groups[group] ??= new Set()).add(ticker); qualified.set(ticker, [...new Set([...(qualified.get(ticker) ?? []), group])]); };
  // The whole market: every stock with a real bar in the last five sessions. Nothing is filtered out before screening.
  for (const [n, ticker] of market.tickers.entries()) {
    const s = market.series[n]!;
    let recent = false;
    for (let k = Math.max(0, i - 4); k <= i; k++) if (Number.isFinite(s.c[k])) recent = true;
    if (!recent) continue;
    baselines.set(ticker, baselineAt(s, i, return63(spy, i)));
    const day = dayAt(s, i);
    if (day) for (const group of screenReasons(baselineAt(s, i - 1, return63(spy, i - 1)), day)) mark(ticker, group);
  }
  for (const [group, list] of Object.entries(await automaticGroups(date))) for (const ticker of list ?? []) mark(ticker, group as ScreenGroup);
  const fall = waterfall(groups);
  const report = { screen: RETENTION_RULES.version, session: date, marketStocks: baselines.size, groups: fall.rows, uniqueToday: fall.unique.length,
    excludedToday: [...baselines.keys()].filter((t) => !qualified.has(t)).length, estimatedThreeMonthBytes: estimateDetailBytes(fall.unique.length) };
  if (!write) { console.log(JSON.stringify({ ...report, written: false }, null, 2)); return; }
  const { IntradayUniverseStore } = await import("../src/market-data/intraday-universe-store");
  const store = new IntradayUniverseStore();
  const existing = new Map((await store.readAll()).map((r) => [r.ticker, r]));
  // Refresh every baseline, keep each stock's saved retention state, then apply today's pass.
  const merged: UniverseRow[] = [...new Set([...baselines.keys(), ...existing.keys(), ...qualified.keys()])].map((ticker) => {
    const prior = existing.get(ticker), baseline = baselines.get(ticker);
    return { ticker, as_of: baseline ? date : prior?.as_of ?? date, baseline: baseline ?? prior?.baseline ?? baselineAt({ o: [], h: [], l: [], c: [], v: [] }, 0, null),
      retained: prior?.retained ?? false, automatic: prior?.automatic ?? false, reasons: prior?.reasons ?? [], first_qualified: prior?.first_qualified ?? null, last_qualified: prior?.last_qualified ?? null };
  });
  const result = updateRetention(merged, qualified, date);
  await store.upsert(result.rows);
  console.log(JSON.stringify({ ...report, written: true, listSize: result.retained.length, addedToList: result.added.length, waitingForRoom: result.deferred.length,
    droppedAfterNinetyDays: result.expired.length, estimatedListBytes: estimateDetailBytes(result.retained.length), deletedBars: 0 }, null, 2));
}
if (process.argv[1]?.endsWith("retention-screen.ts")) main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Retention screen failed"); process.exitCode = 1; });
