import { readFile, writeFile } from "node:fs/promises";
import { UNIVERSAL_RULES, type Outcome } from "../src/researchers/universal/rules";
import { departmentReport, leadReport, peerEdge, type DepartmentReport, type VersionInput } from "../src/researchers/universal/department";
import { regimeByDate } from "../src/researchers/universal/regime";

// Grades every saved formula version on the universal rules and writes the Research Lab's department standings.
// Reads the saved, already-exported results only: it never replays a formula, changes a saved record or touches the database.
type Row = Array<string | number | boolean | null>;
interface Listing { id: string; name: string; baseline: string; trades: string }
interface Baseline { asOf: string; metrics: Record<string, string | number | null>; points: Array<{ date: string; benchmark: string | null }> }
interface TradeFile { columns?: string[]; rows?: Row[]; trades?: Array<Record<string, string | number | boolean | null>> }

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
export const departmentOf = (id: string) => id.replace(/-v\d+$/, "");
export const versionOf = (id: string) => `V${/-v(\d+)$/.exec(id)?.[1] ?? "1"}`;
const pct = (v: number | null) => (v === null ? null : Number((v * 100).toFixed(4)));

async function main(): Promise<void> {
  const listings = await read<Listing[]>("/data/researchers.json");
  const loaded = await Promise.all(listings.map(async (l) => ({ listing: l, baseline: await read<Baseline>(l.baseline), trades: outcomesFrom(await read<TradeFile>(l.trades)) })));
  // Market mood comes from the longest saved benchmark series; it is the same market for every department.
  const longest = [...loaded].sort((a, b) => a.baseline.points[0]!.date.localeCompare(b.baseline.points[0]!.date))[0]!;
  const marked = longest.baseline.points.filter((p) => p.benchmark !== null);
  const moods = regimeByDate(marked.map((p) => p.date), marked.map((p) => 100 + Number(p.benchmark)));
  // Every saved run ends where its rules were last shaped, so only trades entered after that date count as unseen.
  const inputs = loaded.map(({ listing, baseline, trades }): VersionInput & { department: string } => ({
    id: listing.id, department: departmentOf(listing.id), frozenOn: baseline.asOf, outcomes: trades, curveReturn: num(baseline.metrics["total_return_net_pct"], "P&L") / 100 }));
  const peerEdges = inputs.map((v) => peerEdge(v)).filter((e): e is number => e !== null);
  const reports: Record<string, DepartmentReport> = {};
  for (const department of [...new Set(inputs.map((v) => v.department))]) reports[department] = departmentReport(inputs.filter((v) => v.department === department), peerEdges, (d) => moods.get(d));
  const unseenTrades = inputs.reduce((a, v) => a + v.outcomes.filter((o) => o.entryDate > v.frozenOn).length, 0);
  const site = {
    rules: UNIVERSAL_RULES.version, savedThrough: loaded.map((l) => l.baseline.asOf).sort().at(-1), unseenTrades,
    departments: Object.entries(reports).map(([id, r]) => ({
      id, top: r.top, stocks: r.cells.filter((c) => !c.cell.includes("|")).length,
      versions: r.versions.map((v) => ({
        id: v.id, version: versionOf(v.id), verdict: v.grade.verdict, failed: v.grade.history.failures, status: v.coverage.status,
        closedTrades: v.grade.summary.closed, averageTradePct: pct(v.grade.summary.averageNet), hurdlePct: pct(v.grade.history.hurdle),
        averageSessions: v.grade.summary.averageSessions === null ? null : Number(v.grade.summary.averageSessions.toFixed(2)),
        profitFactor: v.grade.summary.profitFactor === null ? null : Number(v.grade.summary.profitFactor.toFixed(4)),
        curveReturnPct: pct(inputs.find((i) => i.id === v.id)!.curveReturn), peerLetter: v.grade.peer.letter, peerTopPct: pct(v.grade.peer.topShare),
        stocksKept: r.cells.filter((c) => !c.cell.includes("|") && c.kept.some((k) => k.version === v.id)).length,
        stocksLed: r.cells.filter((c) => !c.cell.includes("|") && c.kept[0]?.version === v.id).length, validatedStocks: v.coverage.validatedKept,
      })),
    })),
  };
  const detail = process.argv.indexOf("--detail");
  if (detail >= 0) await writeFile(process.argv[detail + 1]!, JSON.stringify({ rules: UNIVERSAL_RULES, lead: leadReport(reports), departments: reports }));
  if (process.argv.includes("--write")) await writeFile("public/data/departments.json", JSON.stringify(site, null, 1));
  console.log(JSON.stringify({ mode: process.argv.includes("--write") ? "written" : "dry_run", lead: leadReport(reports), site }, null, 1));
}
if (process.argv[1]?.endsWith("researcher-review.ts")) await main();
