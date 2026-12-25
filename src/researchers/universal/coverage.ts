import { UNIVERSAL_RULES, type UniversalRules } from "./rules";
import { combine, hitRate, type CellRecord, type Tally } from "./reliability";

export interface VersionCells { id: string; cells: Map<string, CellRecord> }
export interface Claim {
  version: string; rate: number; outcomes: number;
  /** True only when the percentage rests on enough unseen results; otherwise it is an examined-history record. */
  validated: boolean;
  risk: { averageLoss: number; worstLoss: number };
}
export interface CellCoverage { cell: string; kept: Claim[]; released: Array<Claim & { coveredBy: string }> }
export type VersionStatus = "active" | "can_be_archived" | "awaiting_results";
export interface VersionCoverage { id: string; status: VersionStatus; kept: number; leads: number; validatedKept: number; released: number; outcomes: number }

function claim(version: string, cell: CellRecord, rules: UniversalRules): Claim | null {
  const all = combine(cell.history, cell.unseen);
  // Value in a stock means it has made money there after costs; a record of losses is nothing to preserve.
  if (!(all.wins > 0) || !(all.sumNet > 0)) return null;
  const validated = cell.unseen.n >= rules.minForwardOutcomesPerStock && cell.unseen.wins > 0 && cell.unseen.sumNet > 0;
  const basis: Tally = validated ? cell.unseen : all;
  return { version, rate: hitRate(basis)!, outcomes: basis.n, validated, risk: { averageLoss: basis.averageLoss, worstLoss: basis.worstLoss } };
}
/** Losses are negative numbers, so "no worse" means not more negative on either measure. */
const riskNoWorse = (challenger: Claim, holder: Claim) => challenger.risk.averageLoss >= holder.risk.averageLoss && challenger.risk.worstLoss >= holder.risk.worstLoss;

/**
 * Coverage preservation, stock by stock (and by market mood): a version keeps a stock unless another version that is itself
 * staying covers the same stock with a validated percentage at least as high and no worse risk. Unvalidated evidence never
 * takes a stock away, so anything uncertain stays. Version numbers carry no rank; `versions` order only breaks ties nothing else settles.
 */
export function preserveCoverage(versions: readonly VersionCells[], rules: UniversalRules = UNIVERSAL_RULES): { cells: CellCoverage[]; versions: VersionCoverage[] } {
  const order = new Map(versions.map((v, i) => [v.id, i]));
  const keys = new Set<string>();
  for (const v of versions) for (const k of v.cells.keys()) keys.add(k);
  const cells: CellCoverage[] = [];
  const breadth = new Map(versions.map((v) => [v.id, [...v.cells].filter(([k, c]) => !k.includes("|") && claim(v.id, c, rules)).length]));
  const tally = new Map<string, VersionCoverage>(versions.map((v) => {
    let outcomes = 0;
    for (const [k, c] of v.cells) if (!k.includes("|")) outcomes += c.history.n + c.unseen.n;
    return [v.id, { id: v.id, status: "awaiting_results", kept: 0, leads: 0, validatedKept: 0, released: 0, outcomes }];
  }));
  for (const key of [...keys].sort()) {
    const claims: Claim[] = [];
    for (const v of versions) { const cell = v.cells.get(key); const c = cell && claim(v.id, cell, rules); if (c) claims.push(c); }
    if (!claims.length) continue;
    // On an exact tie the version covering more stocks keeps this one, so a narrower version it fully matches is free to leave.
    claims.sort((a, b) => b.rate - a.rate || breadth.get(b.version)! - breadth.get(a.version)! || b.outcomes - a.outcomes || order.get(a.version)! - order.get(b.version)!);
    const kept: Claim[] = [], released: CellCoverage["released"] = [];
    for (const c of claims) {
      const by = kept.find((k) => k.validated && k.rate >= c.rate && riskNoWorse(k, c));
      if (by) { released.push({ ...c, coveredBy: by.version }); tally.get(c.version)!.released++; }
      else { kept.push(c); const t = tally.get(c.version)!; t.kept++; if (c.validated) t.validatedKept++; }
    }
    tally.get(kept[0]!.version)!.leads++;
    cells.push({ cell: key, kept, released });
  }
  for (const t of tally.values()) t.status = t.kept > 0 ? "active" : t.outcomes > 0 ? "can_be_archived" : "awaiting_results";
  return { cells, versions: [...tally.values()] };
}
