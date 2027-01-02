import { appendFile, mkdir, rename, writeFile } from "node:fs/promises";
import type { Decision } from "../src/researchers/universal/audits";
import { UNIVERSAL_RULES } from "../src/researchers/universal/rules";
import { dailyReview } from "../src/researchers/universal/review";
import { leadReport } from "../src/researchers/universal/department";
import { emptyLedger, forwardOutcomes, mergeForward } from "../src/researchers/universal/forward";
import { departmentOf, siteStandings } from "../src/researchers/universal/standings";
import { REVIEW_WINDOWS, followThrough, scanDiscoveries, startingFloor, type Discovery } from "../src/researchers/universal/discovery";
import { forwardPath, gradeAll } from "./researcher-review";
import { openResearch, replayVersion, savedFloors } from "./researcher-replay";
import { buildResearchQueue, type QueueQualification } from "../src/news-evidence/queue";
import { automaticGroups } from "./retention-screen";

// The after-close daily review, run once the day's final price sync has finished. Paper only: it re-runs every frozen formula
// version on the price history, records each decision, adds newly finished forward trades to the unseen results, runs the
// audits and re-grades. It never edits a saved formula or result, places no order and removes no stock from research.
const LISTED = 25;
const top = <T>(list: readonly T[]) => ({ count: list.length, first: list.slice(0, LISTED) });

const started = Date.now(), write = process.argv.includes("--write");
const research = await openResearch();
const { versions, ledgers, savedThrough, market, asOf, today, moods } = research;

// Discovery, once per department: moves found at today's close (smaller, faster and consecutive-gain moves as well as reference
// ones), and what the moves found one holding time ago went on to do, which is the running check on each floor.
const departments: Record<string, { found: Discovery[]; summary: unknown }> = {};
for (const department of new Set(versions.map((v) => v.department))) {
  const window = REVIEW_WINDOWS[department];
  if (!window) throw new Error(`No review window is set for ${department}`);
  const saved = await savedFloors(department, asOf), found: Discovery[] = [], due = today - window.horizonSessions, after = followThrough(market, window, moods);
  scanDiscoveries(market, window, (d, index) => { if (index === today) found.push(d); else if (index === due) after.add(d, index); },
    { moods, fromIndex: Math.max(0, due), ...(saved ? { floors: saved.floors } : {}) });
  departments[department] = { found, summary: { referenceGain: window.targetGain, referenceSessions: window.horizonSessions, startingFloor: startingFloor(window),
    stocksWithOwnFloor: saved?.floors.size ?? 0, floorsLearnedThrough: saved?.learnedThrough ?? null, foundToday: found.length, foundOneHoldingTimeAgo: after.report() } };
}

let decisionsSeen = 0, decisionsKept = 0, bytesWritten = 0;
if (write) await mkdir("data/research/forward", { recursive: true });
const reviews: unknown[] = [], updated: typeof versions = [], files: Array<[string, string]> = [];
const queueQualifications: QueueQualification[] = [];
for (const version of versions) {
  const window = REVIEW_WINDOWS[version.department]!;
  // Every decision is seen; kept are all qualifications (the audits need them) and the turn-aways of the last holding time, which explain missed moves.
  const since = market.sessions[Math.max(0, today - window.horizonSessions)]!;
  const decisions: Decision[] = [];
  const { trades, universe } = await replayVersion(research, version, (d) => {
    decisionsSeen++;
    if (d.qualified || d.date >= since) decisions.push(d);
    if (d.qualified && d.date === asOf) queueQualifications.push({ ticker: d.ticker, department: version.department, version: version.id, score: d.score ?? null, signalDate: d.date });
  });
  decisionsKept += decisions.length;
  const merged = mergeForward(ledgers.get(version.id) ?? emptyLedger(version.key, version.frozenOn), trades, asOf);
  const review = dailyReview({ date: asOf, trades, market, decisions, ...window, discoveries: departments[version.department]!.found, ...(universe ? { universe: new Set(universe) } : {}) });
  const turnedAwayBy: Record<string, number> = {};
  for (const m of review.missed.missed) { const why = m.reason ?? "not_looked_at_or_no_decision_recorded"; turnedAwayBy[why] = (turnedAwayBy[why] ?? 0) + 1; }
  reviews.push({
    id: version.id, frozenOn: version.frozenOn, decisionsRecorded: decisions.length,
    today: { finished: review.recommendations.closedToday.length, profitable: review.recommendations.profitable, stillOpen: review.recommendations.stillOpen, trades: top(review.recommendations.closedToday) },
    forward: { finished: merged.ledger.rows.length, open: merged.ledger.open.length, addedToday: merged.added, changedOnRecompute: merged.disagreements, noLongerReproduced: merged.notReproduced, combinedReturnPct: merged.ledger.curveReturnPct },
    missedMoves: { ...window, moves: review.missed.opportunities, caught: review.missed.captured, unverifiable: review.missed.unverifiable, turnedAwayBy, ...top(review.missed.missed) },
    discovery: { ...review.discovery, missed: review.discovery.missed.slice(0, LISTED) },
    boughtAfterLongWait: { formal: review.boughtAfterLongWait.filter((d) => d.formal).length, ...top(review.boughtAfterLongWait) },
    stillWaitingToBeBought: { formal: review.stillWaiting.filter((d) => d.formal).length, ...top(review.stillWaiting) },
    qualifiedRepeatedlyNeverBought: { formal: review.qualifiedNeverBought.filter((d) => d.formal).length, ...top(review.qualifiedNeverBought) },
    earlierExit: { trades: review.earlierExit.trades, actualAverage: review.earlierExit.actualAverage, best: review.earlierExit.best, shareBetterEarlier: review.earlierExit.shareBetterEarlier, averageGivenBack: review.earlierExit.averageGivenBack },
    ideas: review.ideas,
  });
  files.push([forwardPath(version.id), JSON.stringify(merged.ledger)]);
  updated.push({ ...version, unseenCurveReturn: merged.ledger.curveReturnPct === null ? null : Number(merged.ledger.curveReturnPct) / 100,
    outcomes: [...version.outcomes.filter((o) => o.entryDate <= version.frozenOn), ...forwardOutcomes(merged.ledger)] });
  // Publish each completed evaluation immediately; versions still being evaluated keep their previous evidence.
  if (write) {
    await writeFile(forwardPath(version.id), JSON.stringify(merged.ledger));
    const current = versions.map(v => updated.find(u => u.id === v.id) ?? v);
    await writeFile("public/data/departments.json.pending", JSON.stringify(siteStandings({ versions: current, reports: gradeAll(current, moods), savedThrough, reviewedThrough: asOf }), null, 1));
    await rename("public/data/departments.json.pending", "public/data/departments.json");
  }
}

const reports = gradeAll(updated, moods);
const site = siteStandings({ versions: updated, reports, savedThrough, reviewedThrough: asOf });
const guaranteed: Record<string, readonly string[]> = {};
for (const [group, list] of Object.entries(await automaticGroups(asOf))) if (list) guaranteed[group] = list;
const researchQueue = buildResearchQueue({ asOf, qualifications: queueQualifications, guaranteed });
// The evidence queue is deterministic and separate from price retention; its provider checkpoints are private database records.
files.push(["data/research/queue.json", JSON.stringify(researchQueue)]);
files.push([`data/research/reviews/${asOf}.json`, JSON.stringify({ date: asOf, rules: UNIVERSAL_RULES.version, priceHistory: { basis: research.history.basis, sessions: market.sessions.length, stocks: market.tickers.length },
  lead: leadReport(reports), discovery: Object.fromEntries(Object.entries(departments).map(([id, d]) => [id, d.summary])), versions: reviews })]);
files.push(["public/data/departments.json", JSON.stringify(site, null, 1)]);
for (const [, text] of files) bytesWritten += Buffer.byteLength(text);
if (write) {
  await mkdir("data/research", { recursive: true }); await mkdir("data/research/forward", { recursive: true }); await mkdir("data/research/reviews", { recursive: true });
  for (const [path, text] of files) await writeFile(path, text);
}
const reviewBytes = Buffer.byteLength(files.at(-2)![1]);
const summary = {
  mode: write ? "written" : "dry_run", reviewed: asOf, savedThrough, versions: versions.length, departments: new Set(versions.map((v) => departmentOf(v.id))).size,
  queue: { qualifiedToday: queueQualifications.length, lanes: researchQueue.lanes.length, unscored: researchQueue.unscored, guaranteed: Object.values(researchQueue.guaranteed).reduce((n, list) => n + list.length, 0) },
  forwardTrades: { finished: site.unseenTrades, addedToday: (reviews as Array<{ forward: { addedToday: number } }>).reduce((a, r) => a + r.forward.addedToday, 0) },
  capacity: { seconds: Math.round((Date.now() - started) / 1000), peakMemoryMb: Math.round(process.resourceUsage().maxRSS / 1024), decisionsSeen, decisionsKept,
    bytesThisRun: bytesWritten, dailyReviewBytes: reviewBytes, estimatedReviewMbPerYear: Number(((reviewBytes * 252) / 1e6).toFixed(1)), databaseBytesWritten: 0 },
  lead: leadReport(reports),
};
console.log(JSON.stringify(summary, null, 1));
if (process.env["GITHUB_STEP_SUMMARY"]) await appendFile(process.env["GITHUB_STEP_SUMMARY"], `### Daily researcher review: ${asOf}\n\n\`\`\`json\n${JSON.stringify(summary, null, 1)}\n\`\`\`\n`);
