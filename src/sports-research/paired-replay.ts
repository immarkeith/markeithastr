import type { DailyBar } from "../market-data/types";
import type { ReplayConfig, ReplayCandidate } from "./backtest-types";
import { runReplay } from "./replay";

/** Evidence availability must be independently established, not inferred from occurrence. */
export interface DiscoveryEvidence {
  candidate: ReplayCandidate;
  eventPublicDate: string | null;
  relationshipPublicDate: string | null;
  discoveredDate: string | null;
}
function known(date: string | null, cutoff: string): boolean {
  return date !== null && /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= cutoff;
}

/** Separate paper-only reports; never writes hindsight into original scores or P&L. */
export function runPairedSportsReplay(
  config: Omit<ReplayConfig, "candidates">,
  evidence: readonly DiscoveryEvidence[],
  bars: DailyBar[],
) {
  const events = new Map(config.events.map(event => [event.key, event]));
  const ordered = [...evidence].sort((a,b) =>
    (events.get(a.candidate.eventKey)?.occurredDate ?? "").localeCompare(events.get(b.candidate.eventKey)?.occurredDate ?? "") ||
    a.candidate.key.localeCompare(b.candidate.key));
  const eligible = ordered.filter(({candidate, eventPublicDate, relationshipPublicDate, discoveredDate}) => {
    const event = events.get(candidate.eventKey);
    return event !== undefined && known(eventPublicDate, event.occurredDate) &&
      known(relationshipPublicDate, event.occurredDate) && known(discoveredDate, event.occurredDate);
  });
  const original = runReplay({...config, key: config.key + ":historical", candidates: eligible.map(x => x.candidate)}, bars);
  const originalKeys = new Set(eligible.map(x => x.candidate.key));
  const misses = ordered.filter(x => !originalKeys.has(x.candidate.key)).map(x => {
    const cutoff = events.get(x.candidate.eventKey)?.occurredDate;
    const actionable = cutoff !== undefined && known(x.eventPublicDate, cutoff) && known(x.relationshipPublicDate, cutoff);
    return {candidateKey: x.candidate.key, eventKey: x.candidate.eventKey, ticker: x.candidate.ticker,
      classification: actionable ? "available_but_not_discovered" : "later_or_unverified_information",
      actionable};
  });
  const actionableKeys = new Set(misses.filter(x => x.actionable).map(x => x.candidateKey));
  const counterfactual = runReplay({...config, key: config.key + ":hindsight",
    candidates: ordered.filter(x => originalKeys.has(x.candidate.key) || actionableKeys.has(x.candidate.key)).map(x => x.candidate)}, bars);
  return {original, hindsight: {counterfactual, misses, predictiveAccuracyEligible: false as const}};
}
