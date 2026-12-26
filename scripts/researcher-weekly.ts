import { appendFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { delayedPurchases, neverPurchased, stillWaiting, type Decision } from "../src/researchers/universal/audits";
import { UNIVERSAL_RULES } from "../src/researchers/universal/rules";
import { leadReport, toOutcomes } from "../src/researchers/universal/department";
import { earlierExitStudy } from "../src/researchers/universal/exits";
import { REVIEW_WINDOWS, floorsToFile, followThrough, heldDuring, learnFloors, scanDiscoveries, startingFloor } from "../src/researchers/universal/discovery";
import { gradeAll } from "./researcher-review";
import { arg, floorPath, openResearch, replayVersion, type Research } from "./researcher-replay";

// Weekend researcher work. Paper only; writes small files to this repository and nothing else.
//   --mode deep (Saturday): the whole history instead of one day. Each stock's own discovery floor is learned and checked against
//     what followed, every version's one-month and two-month qualification audits are run in full, and versions are compared stock by stock.
//   --mode prep (Sunday): finishes the Saturday work if it did not complete, lists weekday reviews that never ran, and sets out
//     what each department carries into the coming week.
// Nothing here edits a saved formula or result, places an order or removes a stock from research.
const LISTED = 25;
const top = <T>(list: readonly T[]) => ({ count: list.length, formal: list.filter((d) => (d as { formal?: boolean }).formal).length, first: list.slice(0, LISTED) });
const weeklyPath = (asOf: string, prep = false) => `data/research/weekly/${asOf}${prep ? "-prep" : ""}.json`;
const read = (path: string) => readFile(path, "utf8").catch(() => null);

async function deep(r: Research) {
  const { versions, market, asOf, moods } = r, files: Array<[string, string]> = [];
  const departments: Record<string, unknown> = {}, reviews: unknown[] = [];
  for (const department of new Set(versions.map((v) => v.department))) {
    const window = REVIEW_WINDOWS[department];
    if (!window) throw new Error(`No review window is set for ${department}`);
    const mine = await Promise.all(versions.filter((v) => v.department === department).map(async (version) => {
      const decisions: Decision[] = [];
      const { trades, universe } = await replayVersion(r, version, (d) => { if (d.qualified) decisions.push(d); });
      const exits = earlierExitStudy(trades.filter((t) => t.status === "closed"));
      return { id: version.id, held: heldDuring(toOutcomes(trades)), universe: universe ? new Set(universe) : null,
        tally: { found: 0, caught: 0, reference: 0, referenceCaught: 0, smaller: 0, smallerCaught: 0, faster: 0, fasterCaught: 0, consecutiveSmallerGains: 0, consecutiveCaught: 0 },
        audits: { boughtAfterLongWait: top(delayedPurchases(decisions, market.sessions)), stillWaitingToBeBought: top(stillWaiting(decisions, market.sessions, asOf)), qualifiedRepeatedlyNeverBought: top(neverPurchased(decisions, market.sessions)) },
        earlierExit: { trades: exits.trades, actualAverage: exits.actualAverage, best: exits.best, shareBetterEarlier: exits.shareBetterEarlier, averageGivenBack: exits.averageGivenBack } };
    }));
    const floors = learnFloors(market, window, { through: asOf, moods }), after = followThrough(market, window, moods);
    scanDiscoveries(market, window, (d, index) => {
      after.add(d, index);
      for (const v of mine) {
        if (v.universe && !v.universe.has(d.ticker)) continue;
        const caught = v.held(d), t = v.tally;
        t.found++; if (caught) t.caught++;
        if (d.tier === "reference") { t.reference++; if (caught) t.referenceCaught++; } else { t.smaller++; if (caught) t.smallerCaught++; }
        if (d.faster) { t.faster++; if (caught) t.fasterCaught++; }
        if (d.accumulated) { t.consecutiveSmallerGains++; if (caught) t.consecutiveCaught++; }
      }
    }, { moods, floors });
    files.push([floorPath(department), JSON.stringify(floorsToFile(department, window, asOf, floors))]);
    departments[department] = { referenceGain: window.targetGain, referenceSessions: window.horizonSessions, startingFloor: startingFloor(window), stocksWithOwnFloor: floors.size,
      note: "Examined history: these floors were learned from the same prices, so this table shows how moves behaved, not proof a floor works. Moves found on later days test it.",
      whatFollowedEachKindOfMove: after.report() };
    for (const v of mine) reviews.push({ id: v.id, discovery: v.tally, ...v.audits, earlierExit: v.earlierExit });
  }
  const reports = gradeAll(versions, moods);
  const comparisons = Object.entries(reports).map(([department, report]) => {
    const released = report.cells.flatMap((c) => c.released.map((x) => ({ stock: c.cell, version: x.version, coveredBy: x.coveredBy, how: x.how })));
    return { department, stocksCompared: report.cells.length, handedOver: released.length, byJointComparison: released.filter((x) => x.how === "joint_comparison").length, first: released.slice(0, LISTED) };
  });
  const report = { date: asOf, mode: "deep", rules: UNIVERSAL_RULES.version, priceHistory: { basis: r.history.basis, sessions: market.sessions.length, stocks: market.tickers.length },
    lead: leadReport(reports), comparisons, discovery: departments, versions: reviews };
  files.push([weeklyPath(asOf), JSON.stringify(report)]);
  return { files, report };
}

const started = Date.now(), write = process.argv.includes("--write"), mode = arg("mode") ?? "deep";
if (mode !== "deep" && mode !== "prep") throw new Error("--mode must be deep or prep");
const research = await openResearch();
const { asOf, market } = research;
let files: Array<[string, string]> = [], summary: Record<string, unknown>;
if (mode === "deep") {
  const done = await deep(research);
  files = done.files;
  summary = { lead: done.report.lead, comparisons: done.report.comparisons.map(({ first: _first, ...c }) => c),
    discovery: Object.fromEntries(Object.entries(done.report.discovery).map(([id, d]) => [id, { startingFloor: (d as { startingFloor: number }).startingFloor, stocksWithOwnFloor: (d as { stocksWithOwnFloor: number }).stocksWithOwnFloor }])) };
} else {
  const unfinished: string[] = [];
  let weekly = await read(weeklyPath(asOf));
  const floorsCurrent = await Promise.all(Object.keys(REVIEW_WINDOWS).map(async (d) => { const text = await read(floorPath(d)); return text !== null && (JSON.parse(text) as { learnedThrough: string }).learnedThrough === asOf; }));
  if (!weekly || floorsCurrent.includes(false)) {
    unfinished.push(`Saturday's deep review through ${asOf} had not been saved; it was run now.`);
    const done = await deep(research);
    files = done.files; weekly = JSON.stringify(done.report);
  }
  const reviewed = new Set((await readdir("data/research/reviews").catch(() => [] as string[])).map((f) => f.replace(".json", "")));
  const missingDays = market.sessions.slice(-5).filter((d) => !reviewed.has(d));
  if (missingDays.length) unfinished.push(`No daily review was saved for ${missingDays.join(", ")}. Forward results catch up by themselves at the next daily review; only those days' written reviews are absent.`);
  const deepReport = JSON.parse(weekly) as Awaited<ReturnType<typeof deep>>["report"];
  const carry = (deepReport.versions as Array<{ id: string; stillWaitingToBeBought: ReturnType<typeof top>; qualifiedRepeatedlyNeverBought: ReturnType<typeof top> }>).map((v) => ({
    id: v.id, openForwardTrades: research.ledgers.get(v.id)?.open.length ?? 0,
    watch: { stillWaitingToBeBought: v.stillWaitingToBeBought, qualifiedRepeatedlyNeverBought: { count: v.qualifiedRepeatedlyNeverBought.count, formal: v.qualifiedRepeatedlyNeverBought.formal } } }));
  const prep = { date: asOf, mode: "prep", rules: UNIVERSAL_RULES.version, unfinished, discoveryFloors: deepReport.discovery, versions: carry };
  files.push([weeklyPath(asOf, true), JSON.stringify(prep)]);
  summary = { unfinished, missingDailyReviews: missingDays, versionsPrepared: carry.length };
}
let bytes = 0;
for (const [, text] of files) bytes += Buffer.byteLength(text);
if (write) {
  await mkdir("data/research/weekly", { recursive: true }); await mkdir("data/research/discovery", { recursive: true });
  for (const [path, text] of files) await writeFile(path, text);
}
const out = { mode: write ? "written" : "dry_run", run: mode, through: asOf, ...summary,
  capacity: { seconds: Math.round((Date.now() - started) / 1000), peakMemoryMb: Math.round(process.resourceUsage().maxRSS / 1024), files: files.length, bytesThisRun: bytes, estimatedMbPerYear: Number(((bytes * 52) / 1e6).toFixed(1)), databaseBytesWritten: 0 } };
console.log(JSON.stringify(out, null, 1));
if (process.env["GITHUB_STEP_SUMMARY"]) await appendFile(process.env["GITHUB_STEP_SUMMARY"], `### Weekend researcher review (${mode}): ${asOf}\n\n\`\`\`json\n${JSON.stringify(out, null, 1)}\n\`\`\`\n`);
