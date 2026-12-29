import { UNIVERSAL_RULES, type UniversalRules } from "./rules";
import type { DepartmentReport, VersionInput } from "./department";
import type { ForecastAccuracy } from "./forecast";
import type { ProfitCheck, TradeSummary } from "./grading";
import { summarize } from './grading';
import { monthlyConsistency } from './consistency';

export const departmentOf = (id: string) => id.replace(/-v\d+$/, "");
export const versionOf = (id: string) => `V${/-v(\d+)$/.exec(id)?.[1] ?? "1"}`;
const pct = (v: number | null | undefined) => (v === null || v === undefined ? null : Number((v * 100).toFixed(4)));
const round = (v: number | null, digits: number) => (v === null ? null : Number(v.toFixed(digits)));

/** The three measures, side by side and never merged: win rate (with its likely range), then profitability and move size. */
function measures(s: TradeSummary, check: ProfitCheck) {
  return {
    closedTrades: s.closed, stage: check.stage, failed: check.failures,
    winRatePct: pct(s.winRate), winRateLowPct: pct(s.winRange?.low), winRateHighPct: pct(s.winRange?.high),
    averageTradePct: pct(s.averageNet), averageWinPct: pct(s.averageWin), averageLossPct: s.closed > s.wins ? pct(s.averageLoss) : null, worstLossPct: s.closed > s.wins ? pct(s.worstLoss) : null,
    profitFactor: round(s.profitFactor, 4), averageSessions: round(s.averageSessions, 2), hurdlePct: pct(check.hurdle),
  };
}

/**
 * The Research Lab's standings file. Predictive accuracy appears only for a version that states explicit forecast targets;
 * until then it is null, and a win rate is never shown in its place. No combined ranking percentage is produced.
 */
export function siteStandings(input: {
  versions: ReadonlyArray<VersionInput & { department: string }>; reports: Record<string, DepartmentReport>;
  savedThrough: string; reviewedThrough: string | null; forecasts?: ReadonlyMap<string, ForecastAccuracy>; rules?: UniversalRules;
}) {
  const rules = input.rules ?? UNIVERSAL_RULES;
  const base = (cells: DepartmentReport["cells"]) => cells.filter((c) => !c.cell.includes("|"));
  return {
    rules: rules.version, savedThrough: input.savedThrough, reviewedThrough: input.reviewedThrough,
    startingBenchmarks: { yearlyRatePct: pct(rules.annualHurdle), tradesForPreliminaryGrade: rules.minTradesForGrade, unseenResultsForPreliminaryFigure: rules.preliminaryOutcomesPerStock,
      unseenResultsForStrongerEvidence: rules.strongerEvidenceOutcomes, sessionsQualifyingBeforeAudit: rules.delayedPurchaseSessions, sessionsQualifyingBeforeFormalAudit: rules.formalAuditSessions, separateQualificationsBeforeAudit: rules.repeatedQualificationEvents },
    unseenTrades: input.versions.reduce((a, v) => a + v.outcomes.filter((o) => o.entryDate > v.frozenOn && o.status === "closed").length, 0),
    departments: Object.entries(input.reports).map(([id, r]) => ({
      id, top: r.top, stocks: base(r.cells).length,
      versions: r.versions.map((v) => {
        const source = input.versions.find((i) => i.id === v.id)!, accuracy = input.forecasts?.get(v.id);
        return {
          id: v.id, version: versionOf(v.id), frozenOn: source.frozenOn, verdict: v.grade.verdict, status: v.coverage.status, coverageNote: v.coverage.note,
          ...measures(v.grade.summary, v.grade.history), curveReturnPct: pct(source.curveReturn), peerLetter: v.grade.peer.letter, peerTopPct: pct(v.grade.peer.topShare),
          // Current display evidence includes newly finished forward results, without regrading saved history in place.
          ...(() => { const s = summarize(source.outcomes); return { closedTrades: s.closed, winRatePct: pct(s.winRate), winRateLowPct: pct(s.winRange?.low), winRateHighPct: pct(s.winRange?.high),
            averageTradePct: pct(s.averageNet), profitFactor: round(s.profitFactor, 4) }; })(),
          consistency: monthlyConsistency(source.outcomes, input.reviewedThrough ?? input.savedThrough),
          unseen: { ...measures(v.grade.unseenSummary, v.grade.unseen), openTrades: source.outcomes.filter((o) => o.entryDate > source.frozenOn && o.status === "open").length, curveReturnPct: pct(source.unseenCurveReturn) },
          predictiveAccuracy: accuracy && accuracy.stated > 0 ? { forecasts: accuracy.stated, scored: accuracy.scored, pending: accuracy.pending, evidence: accuracy.evidence,
            directionPct: pct(accuracy.directionRate), directionLowPct: pct(accuracy.directionRange?.low), directionHighPct: pct(accuracy.directionRange?.high),
            averageErrorPp: round(accuracy.averageErrorPp, 2), traded: accuracy.traded, profitableTrades: accuracy.profitableTrades,
            ratePct: pct(accuracy.rate), lowPct: pct(accuracy.range?.low), highPct: pct(accuracy.range?.high), averageRealisedMovePct: pct(accuracy.averageRealisedMove) } : null,
          stocksKept: base(r.cells).filter((c) => c.kept.some((k) => k.version === v.id)).length, stocksLed: base(r.cells).filter((c) => c.kept[0]?.version === v.id).length,
          preliminaryStocks: v.coverage.preliminaryKept, strongerStocks: v.coverage.strongerKept,
        };
      }),
    })),
  };
}
