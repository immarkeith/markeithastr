import { UNIVERSAL_RULES, type UniversalRules } from "./rules";
import { averageNet, combine, winRate, type CellRecord, type Tally } from "./reliability";
import { evidenceFor, likelyRange, type Evidence, type Range } from "./evidence";

export interface VersionCells { id: string; cells: Map<string, CellRecord> }
export interface Claim {
  version: string;
  /** Three separately kept measures of one stock; they are never merged into one percentage. */
  winRate: number; range: Range; averageNet: number;
  risk: { averageLoss: number; worstLoss: number };
  outcomes: number;
  /** "examined" = rests on history the formula was built on; otherwise how many unseen results stand behind it. Never proof. */
  evidence: "examined" | Evidence;
}
export interface CellCoverage { cell: string; kept: Claim[]; released: Array<Claim & { coveredBy: string }> }
export type VersionStatus = "active" | "can_be_archived" | "awaiting_results";
export type CoverageNote = "keeps_stocks" | "no_profitable_stock_yet" | "matched_without_added_coverage" | "matched_and_coverage_expanded" | "no_results";
export interface VersionCoverage { id: string; status: VersionStatus; note: CoverageNote; kept: number; leads: number; preliminaryKept: number; strongerKept: number; released: number; outcomes: number }

function claim(version: string, cell: CellRecord, rules: UniversalRules): Claim | null {
  const all = combine(cell.history, cell.unseen);
  // Value in a stock means it has made money there after costs; a record of losses is nothing to preserve.
  if (!(all.wins > 0) || !(all.sumNet > 0)) return null;
  const unseen = evidenceFor(cell.unseen.n, rules);
  const onUnseen = unseen !== "collecting" && cell.unseen.wins > 0 && cell.unseen.sumNet > 0;
  const basis: Tally = onUnseen ? cell.unseen : all;
  return { version, winRate: winRate(basis)!, range: likelyRange(basis.wins, basis.n, rules)!, averageNet: averageNet(basis)!, outcomes: basis.n,
    evidence: onUnseen ? unseen : "examined", risk: { averageLoss: basis.averageLoss, worstLoss: basis.worstLoss } };
}
/**
 * A challenger takes a stock only on the stronger-evidence milestone of unseen results, and only when it is at least as good on
 * every measure kept for that stock: win rate, average result, average loss and worst loss (losses are negative numbers).
 * A handful of unseen results, or examined history, never takes a stock away.
 */
const covers = (challenger: Claim, holder: Claim) => challenger.evidence === "stronger" && challenger.winRate >= holder.winRate && challenger.averageNet >= holder.averageNet
  && challenger.risk.averageLoss >= holder.risk.averageLoss && challenger.risk.worstLoss >= holder.risk.worstLoss;

/**
 * Coverage preservation, stock by stock (and by market mood): a version keeps a stock unless another version that is itself
 * staying covers it. A version may be archived only when every stock it had is covered AND the versions covering it reach at
 * least one stock it never did; matching alone, or simply losing money, retires nothing. Archived is never erased.
 * Version numbers carry no rank; `versions` order only breaks ties nothing else settles.
 */
export function preserveCoverage(versions: readonly VersionCells[], rules: UniversalRules = UNIVERSAL_RULES): { cells: CellCoverage[]; versions: VersionCoverage[] } {
  const order = new Map(versions.map((v, i) => [v.id, i]));
  const keys = new Set<string>();
  for (const v of versions) for (const k of v.cells.keys()) keys.add(k);
  const cells: CellCoverage[] = [];
  const stocks = new Map(versions.map((v) => [v.id, new Set([...v.cells].filter(([k, c]) => !k.includes("|") && claim(v.id, c, rules)).map(([k]) => k))]));
  const breadth = (id: string) => stocks.get(id)!.size;
  const tally = new Map<string, VersionCoverage>(versions.map((v) => {
    let outcomes = 0;
    for (const [k, c] of v.cells) if (!k.includes("|")) outcomes += c.history.n + c.unseen.n;
    return [v.id, { id: v.id, status: "awaiting_results", note: "no_results", kept: 0, leads: 0, preliminaryKept: 0, strongerKept: 0, released: 0, outcomes }];
  }));
  const keptStocks = new Map(versions.map((v) => [v.id, new Set<string>()])), coveredBy = new Map(versions.map((v) => [v.id, new Set<string>()]));
  for (const key of [...keys].sort()) {
    const claims: Claim[] = [];
    for (const v of versions) { const cell = v.cells.get(key); const c = cell && claim(v.id, cell, rules); if (c) claims.push(c); }
    if (!claims.length) continue;
    // On an exact tie the version covering more stocks keeps this one, so a narrower version it fully matches is free to leave.
    claims.sort((a, b) => b.winRate - a.winRate || breadth(b.version) - breadth(a.version) || b.outcomes - a.outcomes || order.get(a.version)! - order.get(b.version)!);
    const kept: Claim[] = [], released: CellCoverage["released"] = [];
    for (const c of claims) {
      const by = kept.find((k) => covers(k, c));
      if (by) { released.push({ ...c, coveredBy: by.version }); tally.get(c.version)!.released++; coveredBy.get(c.version)!.add(by.version); }
      else {
        kept.push(c); const t = tally.get(c.version)!; t.kept++;
        if (c.evidence === "preliminary") t.preliminaryKept++; else if (c.evidence === "stronger") t.strongerKept++;
        if (!key.includes("|")) keptStocks.get(c.version)!.add(key);
      }
    }
    tally.get(kept[0]!.version)!.leads++;
    cells.push({ cell: key, kept, released });
  }
  for (const t of tally.values()) {
    if (t.outcomes === 0) continue;
    t.status = "active";
    if (t.kept > 0) { t.note = "keeps_stocks"; continue; }
    if (t.released === 0) { t.note = "no_profitable_stock_yet"; continue; }
    const own = stocks.get(t.id)!;
    const expanded = [...coveredBy.get(t.id)!].some((id) => [...keptStocks.get(id)!].some((stock) => !own.has(stock)));
    t.note = expanded ? "matched_and_coverage_expanded" : "matched_without_added_coverage";
    if (expanded) t.status = "can_be_archived";
  }
  return { cells, versions: [...tally.values()] };
}
