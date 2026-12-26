import { UNIVERSAL_RULES, holdingHurdle, type UniversalRules } from "./rules";
import { averageNet, combine, winRate, type CellRecord, type Tally } from "./reliability";
import { evidenceFor, likelyRange, type Evidence, type Range } from "./evidence";

export interface VersionCells { id: string; cells: Map<string, CellRecord> }
export interface Claim {
  version: string;
  /** Three separately kept measures of one stock; they are never merged into one percentage. */
  winRate: number; range: Range; averageNet: number;
  risk: { averageLoss: number; worstLoss: number };
  outcomes: number;
  /** For the joint comparison: gains over losses, time held, and the low end of the likely range of the average result. */
  profitFactor: number; averageSessions: number; averageNetLow: number;
  /** "examined" = rests on history the formula was built on; otherwise how many unseen results stand behind it. Never proof. */
  evidence: "examined" | Evidence;
}
export interface CellCoverage { cell: string; kept: Claim[]; released: Array<Claim & { coveredBy: string; how: CoveredHow }> }
export type CoveredHow = "matched_on_every_measure" | "joint_comparison";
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
  const mean = basis.sumNet / basis.n, losses = -basis.averageLoss * (basis.n - basis.wins);
  const spread = basis.n > 1 ? Math.sqrt(Math.max(0, basis.sumSq / basis.n - mean ** 2) * (basis.n / (basis.n - 1))) : Infinity;
  return { version, winRate: winRate(basis)!, range: likelyRange(basis.wins, basis.n, rules)!, averageNet: averageNet(basis)!, outcomes: basis.n,
    profitFactor: losses > 0 ? (basis.sumNet + losses) / losses : Infinity, averageSessions: basis.sumSessions / basis.n,
    averageNetLow: basis.n > 1 ? mean - (rules.uncertaintyZ * spread) / Math.sqrt(basis.n) : -Infinity,
    evidence: onUnseen ? unseen : "examined", risk: { averageLoss: basis.averageLoss, worstLoss: basis.worstLoss } };
}
/**
 * A challenger takes a stock only on the stronger-evidence milestone of unseen results, with a net gain and gains above losses there.
 * Then either it is at least as good on every measure kept for that stock (win rate, average result, average loss, worst loss), or
 * the joint comparison holds: a lower win rate or a slightly larger loss is accepted only when the result is clearly better taken
 * together. "Clearly" uses the low end of the challenger's likely range, never its point estimate, so a close call keeps both.
 * Losses are negative numbers. A handful of unseen results, or examined history, never takes a stock away.
 */
function covers(challenger: Claim, holder: Claim, rules: UniversalRules): CoveredHow | null {
  if (challenger.evidence !== "stronger" || !(challenger.averageNet > 0) || !(challenger.profitFactor > 1)) return null;
  if (challenger.winRate >= holder.winRate && challenger.averageNet >= holder.averageNet && challenger.risk.averageLoss >= holder.risk.averageLoss && challenger.risk.worstLoss >= holder.risk.worstLoss) return "matched_on_every_measure";
  const excess = (c: Claim, net: number) => net - holdingHurdle(c.averageSessions, rules);
  const perRisk = (c: Claim, net: number) => (c.risk.averageLoss < 0 ? net / -c.risk.averageLoss : Infinity);
  const allowed = 1 + rules.riskTolerance;
  const joint =
    // Net profitability: even the low end of the challenger's likely average beats the holder's average.
    challenger.averageNetLow > holder.averageNet
    // Holding time: it also earns more above the minimum for the time each one actually holds.
    && excess(challenger, challenger.averageNetLow) > excess(holder, holder.averageNet)
    // Consistency: gains over losses, not win rate alone.
    && challenger.profitFactor >= holder.profitFactor
    // Risk: losses may be a little larger, never much, and only with more earned per unit of loss.
    && challenger.risk.averageLoss >= holder.risk.averageLoss * allowed && challenger.risk.worstLoss >= holder.risk.worstLoss * allowed
    && perRisk(challenger, challenger.averageNetLow) > perRisk(holder, holder.averageNet);
  return joint ? "joint_comparison" : null;
}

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
      let how: CoveredHow | null = null;
      const by = kept.find((k) => (how = covers(k, c, rules)) !== null);
      if (by && how) { released.push({ ...c, coveredBy: by.version, how }); continue; }
      // A version with a lower win rate comes later in the order; it can still take the stock from one already kept, on the joint comparison.
      for (let i = kept.length - 1; i >= 0; i--) { const won = covers(c, kept[i]!, rules); if (won) released.push({ ...kept.splice(i, 1)[0]!, coveredBy: c.version, how: won }); }
      kept.push(c);
    }
    for (const c of released) { tally.get(c.version)!.released++; coveredBy.get(c.version)!.add(c.coveredBy); }
    for (const c of kept) {
      const t = tally.get(c.version)!; t.kept++;
      if (c.evidence === "preliminary") t.preliminaryKept++; else if (c.evidence === "stronger") t.strongerKept++;
      if (!key.includes("|")) keptStocks.get(c.version)!.add(key);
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
