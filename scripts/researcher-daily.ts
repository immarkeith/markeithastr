import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { easternDate } from "../src/market-data/calendar";
import { openHistory } from "../src/market-data/history";
import { loadHistoryMarket } from "../src/researchers/market";
import { RESEARCHERS } from "../src/researchers/registry";
import type { ResearchTrade } from "../src/researchers/curve";
import type { Decision } from "../src/researchers/universal/audits";
import { UNIVERSAL_RULES } from "../src/researchers/universal/rules";
import { dailyReview } from "../src/researchers/universal/review";
import { leadReport } from "../src/researchers/universal/department";
import { regimeByDate } from "../src/researchers/universal/regime";
import { emptyLedger, forwardOutcomes, mergeForward } from "../src/researchers/universal/forward";
import { departmentOf, siteStandings } from "../src/researchers/universal/standings";
import type { ContinuousConfig } from "../src/sports-research/continuous/types";
import { runContinuousReplay } from "../src/sports-research/continuous/replay";
import { sportsDecisions, sportsReviewTrades } from "../src/sports-research/continuous/decisions";
import { forwardPath, gradeAll, loadVersions } from "./researcher-review";

// The after-close daily review, run once the day's final price sync has finished. Paper only: it re-runs every frozen formula
// version on the price history, records each decision, adds newly finished forward trades to the unseen results, runs the
// audits and re-grades. It never edits a saved formula or result, places no order and removes no stock from research.

/** What counts as a move worth asking about, per department: a starting definition for the missed-move review, not a trading rule. */
const REVIEW_WINDOWS: Record<string, { horizonSessions: number; targetGain: number; decisionLagSessions?: number }> = {
  "day-2-day": { horizonSessions: 1, targetGain: 0.03, decisionLagSessions: 1 },
  "short-term-spike": { horizonSessions: 5, targetGain: 0.10 },
  "consumer-entertainment": { horizonSessions: 5, targetGain: 0.08 },
  "byob": { horizonSessions: 10, targetGain: 0.10 },
  "popular": { horizonSessions: 15, targetGain: 0.15 },
  "sports": { horizonSessions: 21, targetGain: 0.15 },
  "long-term": { horizonSessions: 63, targetGain: 0.25 },
};
const LISTED = 25;
const arg = (name: string): string | undefined => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const top = <T>(list: readonly T[]) => ({ count: list.length, first: list.slice(0, LISTED) });

const started = Date.now(), write = process.argv.includes("--write");
const { versions, ledgers, savedThrough } = await loadVersions();
const history = await openHistory({ includeDatabase: !process.argv.includes("--archive-only") });
const market = await loadHistoryMarket(history, "SPY", arg("end") ?? easternDate(new Date()));
const asOf = market.sessions.at(-1)!, today = market.sessions.length - 1;
const spy = market.series[market.tickers.indexOf("SPY")]!;
const moods = regimeByDate(market.sessions, Array.from(spy.c));
const sports = JSON.parse(await readFile("data/sports/continuous-v1.json", "utf8")) as ContinuousConfig;

let decisionsSeen = 0, decisionsKept = 0, bytesWritten = 0;
const reviews: unknown[] = [], updated: typeof versions = [], files: Array<[string, string]> = [];
for (const version of versions) {
  const window = REVIEW_WINDOWS[version.department];
  if (!window) throw new Error(`No review window is set for ${version.department}`);
  const lag = window.decisionLagSessions ?? 0, start = today - window.horizonSessions;
  // Every decision is seen; kept are all qualifications (the two audits need them) and the turn-aways that explain today's missed moves.
  const explain = new Set([market.sessions[start], market.sessions[start + lag]]);
  const decisions: Decision[] = [];
  const observe = (d: Decision) => { decisionsSeen++; if (d.qualified || explain.has(d.date)) decisions.push(d); };
  let trades: Array<ResearchTrade & { tag?: string }>, universe: readonly string[] | null;
  if (version.id === "sports") {
    if (sports.key !== version.key) throw new Error("The Sports settings file does not belong to the saved Sports run");
    universe = sports.universe.map((m) => m.ticker);
    const run = runContinuousReplay({ ...sports, endDate: asOf }, await history.getBars([sports.marketTicker, ...universe], asOf));
    for (const d of sportsDecisions(run.records)) observe(d);
    trades = sportsReviewTrades(run.trades, sports.slippagePerSide);
  } else {
    const def = RESEARCHERS[version.id];
    if (!def || def.key !== version.key) throw new Error(`${version.id} is listed on the site but is not the same run in the researcher list`);
    universe = def.universe;
    trades = def.run(market, observe).trades;
  }
  decisionsKept += decisions.length;
  const merged = mergeForward(ledgers.get(version.id) ?? emptyLedger(version.key, version.frozenOn), trades, asOf);
  const review = dailyReview({ date: asOf, trades, market, decisions, ...window, ...(universe ? { universe: new Set(universe) } : {}) });
  const turnedAwayBy: Record<string, number> = {};
  for (const m of review.missed.missed) { const why = m.reason ?? "not_looked_at_or_no_decision_recorded"; turnedAwayBy[why] = (turnedAwayBy[why] ?? 0) + 1; }
  reviews.push({
    id: version.id, frozenOn: version.frozenOn, decisionsRecorded: decisions.length,
    today: { finished: review.recommendations.closedToday.length, profitable: review.recommendations.profitable, stillOpen: review.recommendations.stillOpen, trades: top(review.recommendations.closedToday) },
    forward: { finished: merged.ledger.rows.length, open: merged.ledger.open.length, addedToday: merged.added, changedOnRecompute: merged.disagreements, noLongerReproduced: merged.notReproduced, combinedReturnPct: merged.ledger.curveReturnPct },
    missedMoves: { ...window, moves: review.missed.opportunities, caught: review.missed.captured, unverifiable: review.missed.unverifiable, turnedAwayBy, ...top(review.missed.missed) },
    boughtAfterLongWait: top(review.boughtAfterLongWait), qualifiedRepeatedlyNeverBought: top(review.qualifiedNeverBought),
    earlierExit: { trades: review.earlierExit.trades, actualAverage: review.earlierExit.actualAverage, best: review.earlierExit.best, shareBetterEarlier: review.earlierExit.shareBetterEarlier, averageGivenBack: review.earlierExit.averageGivenBack },
    ideas: review.ideas,
  });
  files.push([forwardPath(version.id), JSON.stringify(merged.ledger)]);
  updated.push({ ...version, unseenCurveReturn: merged.ledger.curveReturnPct === null ? null : Number(merged.ledger.curveReturnPct) / 100,
    outcomes: [...version.outcomes.filter((o) => o.entryDate <= version.frozenOn), ...forwardOutcomes(merged.ledger)] });
}

const reports = gradeAll(updated, moods);
const site = siteStandings({ versions: updated, reports, savedThrough, reviewedThrough: asOf });
files.push([`data/research/reviews/${asOf}.json`, JSON.stringify({ date: asOf, rules: UNIVERSAL_RULES.version, priceHistory: { basis: history.basis, sessions: market.sessions.length, stocks: market.tickers.length },
  lead: leadReport(reports), versions: reviews })]);
files.push(["public/data/departments.json", JSON.stringify(site, null, 1)]);
for (const [, text] of files) bytesWritten += Buffer.byteLength(text);
if (write) {
  await mkdir("data/research/forward", { recursive: true }); await mkdir("data/research/reviews", { recursive: true });
  for (const [path, text] of files) await writeFile(path, text);
}
const reviewBytes = Buffer.byteLength(files.at(-2)![1]);
const summary = {
  mode: write ? "written" : "dry_run", reviewed: asOf, savedThrough, versions: versions.length, departments: new Set(versions.map((v) => departmentOf(v.id))).size,
  forwardTrades: { finished: site.unseenTrades, addedToday: (reviews as Array<{ forward: { addedToday: number } }>).reduce((a, r) => a + r.forward.addedToday, 0) },
  capacity: { seconds: Math.round((Date.now() - started) / 1000), peakMemoryMb: Math.round(process.resourceUsage().maxRSS / 1024), decisionsSeen, decisionsKept,
    bytesThisRun: bytesWritten, dailyReviewBytes: reviewBytes, estimatedReviewMbPerYear: Number(((reviewBytes * 252) / 1e6).toFixed(1)), databaseBytesWritten: 0 },
  lead: leadReport(reports),
};
console.log(JSON.stringify(summary, null, 1));
if (process.env["GITHUB_STEP_SUMMARY"]) await appendFile(process.env["GITHUB_STEP_SUMMARY"], `### Daily researcher review: ${asOf}\n\n\`\`\`json\n${JSON.stringify(summary, null, 1)}\n\`\`\`\n`);
