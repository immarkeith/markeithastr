import { readFile, writeFile } from "node:fs/promises";
import { UNIVERSAL_RULES, type Outcome } from "../src/researchers/universal/rules";
import { departmentReport, leadReport, peerEdge, type DepartmentReport, type VersionInput } from "../src/researchers/universal/department";
import { regimeByDate, type Regime } from "../src/researchers/universal/regime";
import { departmentOf, siteStandings } from "../src/researchers/universal/standings";
import { forwardOutcomes, type ForwardLedger } from "../src/researchers/universal/forward";

// Grades every saved formula version on the universal rules and writes the Research Lab's department standings.
// Reads the saved exports and the saved forward results only: it never replays a formula, changes a saved record or touches the database.
type Row = Array<string | number | boolean | null>;
interface Listing { id: string; name: string; baseline: string; trades: string }
interface Baseline { key: string; asOf: string; metrics: Record<string, string | number | null>; points: Array<{ date: string; benchmark: string | null }> }
interface TradeFile { columns?: string[]; rows?: Row[]; trades?: Array<Record<string, string | number | boolean | null>> }

export const forwardPath = (id: string) => `data/research/forward/${id}.json`;
const read = async <T>(path: string): Promise<T> => JSON.parse(await readFile(`public${path}`, "utf8")) as T;
const num = (value: unknown, what: string): number => { const n = Number(value); if (value === null || value === "" || !Number.isFinite(n)) throw new Error(`Saved ${what} is not a number`); return n; };

/** Saved histories come in two shapes; compact rows are read through their saved column names, never by position. */
export function outcomesFrom(file: TradeFile): Outcome[] {
  if (file.trades) return file.trades.map((t) => ({ ticker: String(t["ticker"]), entryDate: String(t["buyDate"]), exitDate: t["exitDate"] ? String(t["exitDate"]) : null,
    sessions: num(t["tradingDaysHeld"], "holding time"), netReturn: num(t["pnlPct"], "trade result") / 100, status: t["exitDate"] ? "closed" : "open" }));
  if (!file.columns || !file.rows) throw new Error("Saved trade history has no rows");
  const at = (name: string) => { const i = file.columns!.indexOf(name); if (i < 0) throw new Error(`Saved trade history is missing its ${name} column`); return i; };
  const [ticker, buy, exit, held, net, status] = ["ticker", "buy_date", "exit_date", "sessions_held", "net_return_pct", "status"].map(at) as [number, number, number, number, number, number];
  return file.rows.filter((r) => r[status] !== "unresolved").map((r) => {
    if (r[status] !== "closed" && r[status] !== "open") throw new Error(`Unknown saved trade status ${String(r[status])}`);
    return { ticker: String(r[ticker]), entryDate: String(r[buy]), exitDate: r[exit] === null ? null : String(r[exit]), sessions: num(r[held], "holding time"), netReturn: num(r[net], "trade result") / 100, status: r[status] };
  });
}
const exists = async (path: string) => readFile(path, "utf8").then((text) => text, () => null);
/** Saved versions with their examined history (the saved exports) and, when any exist, their saved forward results as the unseen tier. */
export async function loadVersions() {
  const listings = await read<Listing[]>("/data/researchers.json");
  const loaded = await Promise.all(listings.map(async (l) => {
    const baseline = await read<Baseline>(l.baseline), text = await exists(forwardPath(l.id));
    const ledger = text ? JSON.parse(text) as ForwardLedger : null;
    if (ledger && (ledger.key !== baseline.key || ledger.frozenOn !== baseline.asOf)) throw new Error(`Saved forward results for ${l.id} belong to a different run`);
    return { listing: l, baseline, ledger, trades: outcomesFrom(await read<TradeFile>(l.trades)) };
  }));
  // Market mood comes from the longest saved benchmark series; it is the same market for every department.
  const longest = [...loaded].sort((a, b) => a.baseline.points[0]!.date.localeCompare(b.baseline.points[0]!.date))[0]!;
  const marked = longest.baseline.points.filter((p) => p.benchmark !== null);
  const moods = regimeByDate(marked.map((p) => p.date), marked.map((p) => 100 + Number(p.benchmark)));
  // Every saved run ends where its rules were last shaped, so only trades entered after that date count as unseen.
  const versions = loaded.map(({ listing, baseline, trades, ledger }): VersionInput & { department: string; key: string } => ({
    id: listing.id, key: baseline.key, department: departmentOf(listing.id), frozenOn: baseline.asOf, curveReturn: num(baseline.metrics["total_return_net_pct"], "P&L") / 100,
    unseenCurveReturn: ledger?.curveReturnPct == null ? null : Number(ledger.curveReturnPct) / 100,
    outcomes: [...trades.filter((o) => o.entryDate <= baseline.asOf), ...(ledger ? forwardOutcomes(ledger) : [])] }));
  return { versions, moods, ledgers: new Map(loaded.map((l) => [l.listing.id, l.ledger])), savedThrough: loaded.map((l) => l.baseline.asOf).sort().at(-1)!,
    reviewedThrough: loaded.map((l) => l.ledger?.through ?? null).filter((d): d is string => d !== null).sort().at(-1) ?? null };
}
/** Grades every version on the shared rules; `unseenCurves` supplies each version's combined forward P&L when it was just recomputed. */
export function gradeAll(versions: ReadonlyArray<VersionInput & { department: string }>, moods: ReadonlyMap<string, Regime>) {
  const peerEdges = versions.map((v) => peerEdge(v)).filter((e): e is number => e !== null);
  const reports: Record<string, DepartmentReport> = {};
  for (const department of [...new Set(versions.map((v) => v.department))]) reports[department] = departmentReport(versions.filter((v) => v.department === department), peerEdges, (d) => moods.get(d));
  return reports;
}

async function main(): Promise<void> {
  const { versions, moods, savedThrough, reviewedThrough } = await loadVersions();
  const reports = gradeAll(versions, moods);
  const site = siteStandings({ versions, reports, savedThrough, reviewedThrough });
  const detail = process.argv.indexOf("--detail");
  if (detail >= 0) await writeFile(process.argv[detail + 1]!, JSON.stringify({ rules: UNIVERSAL_RULES, lead: leadReport(reports), departments: reports }));
  if (process.argv.includes("--write")) await writeFile("public/data/departments.json", JSON.stringify(site, null, 1));
  console.log(JSON.stringify({ mode: process.argv.includes("--write") ? "written" : "dry_run", lead: leadReport(reports), site }, null, 1));
}
if (process.argv[1]?.endsWith("researcher-review.ts")) await main();
