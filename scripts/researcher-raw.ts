import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { easternDate } from "../src/market-data/calendar";
import { driveFromEnv } from "../src/market-data/drive-client";
import { openRawHistory } from "../src/market-data/raw-reader";
import { parseManifest } from "../src/market-data/raw-history";
import type { OpenPosition } from "../src/researchers/session-update";
import type { ResearchTrade } from "../src/researchers/curve";
import { loadHistoryMarket } from "../src/researchers/market";
import { adjustForSplits, parseSplits, setAsideSplits } from "../src/researchers/raw-prices";
import { RESEARCHERS } from "../src/researchers/registry";
import { emptyLedger, mergeForward, curveReturn, type ForwardLedger } from "../src/researchers/universal/forward";
import { profitCheck, summarize, type TradeSummary } from "../src/researchers/universal/grading";
import { holdingHurdle, UNIVERSAL_RULES, type Outcome } from "../src/researchers/universal/rules";
import { departmentOf } from "../src/researchers/universal/standings";
import { toOutcomes } from "../src/researchers/universal/department";
import type { ContinuousConfig } from "../src/sports-research/continuous/types";
import { runContinuousReplay } from "../src/sports-research/continuous/replay";
import { sportsReviewTrades } from "../src/sports-research/continuous/decisions";

// All seven departments on the raw consolidated (SIP) daily history: every listed stock, delisted ones included. The frozen
// formula versions run exactly as saved; only the prices under them differ. This is a separate track: it never edits, replaces or
// blends with the results made on the original 2,692-stock file. Paper only; it writes small files to this repository.
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const DIR = "data/research/raw", pct = (v: number | null) => v === null ? null : Number((v * 100).toFixed(3));
type Trade = ResearchTrade & { tag?: string };

const started = Date.now(), write = process.argv.includes("--write"), cacheDir = arg("cache-dir") ?? "/tmp/astr/raw-research", index = arg("local-index");
const raw = await openRawHistory({ feed: "sip", drive: index ? null : driveFromEnv(), cacheDir, ...(index ? { local: parseManifest(await readFile(index, "utf8")) } : {}) });
const market = await loadHistoryMarket(raw.history, "SPY", arg("end") ?? easternDate(new Date()));
const asOf = market.sessions.at(-1)!, splits = parseSplits(raw.actions), splitDays = setAsideSplits(market, splits);
/** Stocks every formula was designed on. Results on them are development evidence; the others were never looked at. */
const studied = new Set(JSON.parse(await readFile(`${DIR}/studied-stocks.json`, "utf8")) as string[]);
const sports = JSON.parse(await readFile("data/sports/continuous-v1.json", "utf8")) as ContinuousConfig;

/** The three measures stay apart: win rate, profitability and move size. Predictive accuracy needs stated forecasts, which these versions do not make. */
function measure(outcomes: readonly Outcome[], curve: number | null) {
  const s: TradeSummary = summarize(outcomes), check = profitCheck(s, curve);
  return { finished: s.closed, stocks: new Set(outcomes.map((o) => o.ticker)).size, winRatePct: pct(s.winRate), winRateLikelyPct: s.winRange ? [pct(s.winRange.low), pct(s.winRange.high)] : null,
    averageTradePct: pct(s.averageNet), averageWinPct: pct(s.averageWin), averageLossPct: pct(s.averageLoss), worstTradePct: pct(s.worstLoss), profitFactor: s.profitFactor === null ? null : Number(s.profitFactor.toFixed(3)),
    averageSessions: s.averageSessions === null ? null : Number(s.averageSessions.toFixed(1)), neededPerTradePct: s.averageSessions === null ? null : pct(holdingHurdle(s.averageSessions)), combinedReturnPct: pct(curve), passesProfitCheck: check.pass, notMet: check.failures };
}
const slice = (trades: readonly Trade[], keep: (t: Trade) => boolean) => { const mine = trades.filter(keep); return measure(toOutcomes(mine), curveReturn(mine)); };

/** What each version still holds after the latest close, with the stop now in force: the session updates watch these. */
const positions: OpenPosition[] = [];
const files: Array<[string, string]> = [], versions: unknown[] = [], brief: unknown[] = [];
const run = async (id: string, key: string, trades: Trade[]) => {
  const path = `${DIR}/forward/${id}.json`, text = await readFile(path, "utf8").catch(() => null), rawKey = `${key}:raw-sip`;
  // The first run fixes the date: every trade entered after it is on prices that did not exist when the rules were frozen.
  const ledger = text ? JSON.parse(text) as ForwardLedger : emptyLedger(rawKey, asOf);
  if (ledger.key !== rawKey) throw new Error(`Saved raw forward results for ${id} belong to a different run`);
  for (const t of trades) if (t.status === "open" && t.entryDate > ledger.frozenOn) positions.push({ version: id, department: departmentOf(id), ticker: t.ticker, buyDate: t.entryDate, entry: t.entryPrice, stop: (t as Trade & { stop?: number }).stop ?? t.initialStop });
  const merged = mergeForward(ledger, trades, asOf), examined = trades.filter((t) => t.entryDate <= ledger.frozenOn);
  const years = [...new Set(examined.map((t) => t.entryDate.slice(0, 4)))].sort();
  const row = { id, department: departmentOf(id), key: rawKey, frozenOn: ledger.frozenOn, unresolved: trades.filter((t) => t.status === "unresolved").length,
    allStocks: slice(examined, () => true), studiedStocks: slice(examined, (t) => studied.has(t.ticker)), neverStudiedStocks: slice(examined, (t) => !studied.has(t.ticker)),
    byYear: Object.fromEntries(years.map((y) => { const m = slice(examined, (t) => t.entryDate.startsWith(y)); return [y, { finished: m.finished, averageTradePct: m.averageTradePct, winRatePct: m.winRatePct, profitFactor: m.profitFactor }]; })),
    forward: { finished: merged.ledger.rows.length, open: merged.ledger.open.length, addedToday: merged.added, changedOnRecompute: merged.disagreements, noLongerReproduced: merged.notReproduced, combinedReturnPct: merged.ledger.curveReturnPct } };
  versions.push(row); files.push([path, JSON.stringify(merged.ledger)]);
  brief.push({ id, all: `${row.allStocks.finished} trades, ${row.allStocks.averageTradePct}% average`, neverStudied: `${row.neverStudiedStocks.finished} trades, ${row.neverStudiedStocks.averageTradePct}% average, passes ${row.neverStudiedStocks.passesProfitCheck}`, forward: row.forward.finished });
  console.log(`${id}: ${row.allStocks.finished} finished trades (${Math.round((Date.now() - started) / 1000)} s)`);
};
for (const [id, def] of Object.entries(RESEARCHERS)) await run(id, def.key, def.run(market).trades);
const members = sports.universe.map((m) => m.ticker), sportsRun = runContinuousReplay({ ...sports, endDate: asOf }, adjustForSplits(await raw.history.getBars([sports.marketTicker, ...members], asOf), splits));
await run("sports", sports.key, sportsReviewTrades(sportsRun.trades, sports.slippagePerSide));

const result = { reviewedThrough: asOf, rules: UNIVERSAL_RULES.version, prices: { feed: raw.feed, basis: raw.history.basis, resolution: "daily", sessions: market.sessions.length, firstSession: market.sessions[0], stocks: market.tickers.length, corporateActionsThrough: raw.actionsThrough, unusualSplitDaysSetAside: splitDays },
  note: "The rules were shaped on the studied stocks over these same years, so only the never-studied stocks and the forward results are new evidence; the never-studied stocks still share the same market years. Every version stays Experimental.", versions };
files.push([`${DIR}/open-positions.json`, JSON.stringify({ through: asOf, positions })]);
files.push([`${DIR}/latest.json`, JSON.stringify(result, null, 1)]);
if (write) { await mkdir(`${DIR}/forward`, { recursive: true }); for (const [path, text] of files) await writeFile(path, text); }
const summary = { mode: write ? "written" : "dry_run", reviewedThrough: asOf, stocks: market.tickers.length, sessions: market.sessions.length, seconds: Math.round((Date.now() - started) / 1000), peakMemoryMb: Math.round(process.resourceUsage().maxRSS / 1024),
  bytes: files.reduce((n, [, t]) => n + Buffer.byteLength(t), 0), databaseRowsWritten: 0, versions: brief };
console.log(JSON.stringify(summary, null, 1));
if (process.env["GITHUB_STEP_SUMMARY"]) await appendFile(process.env["GITHUB_STEP_SUMMARY"], `### Researchers on raw SIP prices: ${asOf}\n\n\`\`\`json\n${JSON.stringify(summary, null, 1)}\n\`\`\`\n`);
