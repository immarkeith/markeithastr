import { UNIVERSAL_RULES, type Outcome, type UniversalRules } from "./rules";
import { edgeRatio, gradeFormula, summarize, type FormulaGrade, type Verdict } from "./grading";
import { reliabilityByStock } from "./reliability";
import { preserveCoverage, type CellCoverage, type VersionCoverage } from "./coverage";
import type { Regime } from "./regime";
import type { ResearchTrade } from "../curve";

/** Level 3: one formula version with its own finished results. `frozenOn` is the last date its rules could have been shaped by. */
export interface VersionInput { id: string; frozenOn: string; outcomes: readonly Outcome[]; curveReturn: number | null; unseenCurveReturn?: number | null }
export interface VersionReport { id: string; grade: FormulaGrade; coverage: VersionCoverage }
export interface DepartmentReport { top: string | null; versions: VersionReport[]; cells: CellCoverage[] }

export const toOutcomes = (trades: readonly ResearchTrade[]): Outcome[] => trades.filter((t) => t.status !== "unresolved")
  .map((t) => ({ ticker: t.ticker, entryDate: t.entryDate, exitDate: t.exitDate, sessions: t.sessions, netReturn: t.netReturn, status: t.status as "closed" | "open" }));

const split = (v: VersionInput) => ({ history: v.outcomes.filter((o) => o.entryDate <= v.frozenOn), unseen: v.outcomes.filter((o) => o.entryDate > v.frozenOn) });
/** The value every formula is ranked on against its peers, from examined history. */
export function peerEdge(v: VersionInput, rules: UniversalRules = UNIVERSAL_RULES): number | null { return edgeRatio(summarize(split(v).history), rules); }

const RANK: Record<Verdict, number> = { passes_on_unseen_provisional: 3, passes_history_awaiting_unseen: 2, profitable_not_top_of_peers: 1, fails_profit_check: 0 };

/**
 * Level 2: a department leader. Every version is graded on the same rules, then compared stock by stock so each keeps the
 * stocks where nothing else has matched it. The top performer is the version furthest through the checks, then the one whose
 * saved P&L curve earned most; it is a summary for display and never removes another version's coverage.
 */
export function departmentReport(versions: readonly VersionInput[], peerEdges: readonly number[], regimeAt?: (entryDate: string) => Regime | undefined, rules: UniversalRules = UNIVERSAL_RULES): DepartmentReport {
  const coverage = preserveCoverage(versions.map((v) => ({ id: v.id, cells: reliabilityByStock(v.outcomes, v.frozenOn, regimeAt) })), rules);
  const reports = versions.map((v): VersionReport => {
    const { history, unseen } = split(v);
    return { id: v.id, coverage: coverage.versions.find((c) => c.id === v.id)!,
      grade: gradeFormula({ history, unseen, peerEdges, curveReturn: v.curveReturn, unseenCurveReturn: v.unseenCurveReturn ?? null, rules }) };
  });
  const curve = new Map(versions.map((v) => [v.id, v.curveReturn ?? -Infinity]));
  const top = [...reports].sort((a, b) => RANK[b.grade.verdict] - RANK[a.grade.verdict] || curve.get(b.id)! - curve.get(a.id)!)[0];
  return { top: top?.id ?? null, versions: reports, cells: coverage.cells };
}

/** Level 1: the lead researcher sees each department's standing side by side; it blends no results and changes no formula. */
export function leadReport(departments: Record<string, DepartmentReport>) {
  return Object.entries(departments).map(([department, r]) => {
    const top = r.versions.find((v) => v.id === r.top);
    return { department, top: r.top, verdict: top?.grade.verdict ?? null, activeVersions: r.versions.filter((v) => v.coverage.status === "active").length,
      archivableVersions: r.versions.filter((v) => v.coverage.status === "can_be_archived").map((v) => v.id), stocksCovered: r.cells.filter((c) => !c.cell.includes("|")).length };
  });
}
