import type { Market } from "../market";
import type { ResearchTrade } from "../curve";
import { delayedPurchases, neverPurchased, type Decision } from "./audits";
import { earlierExitStudy } from "./exits";
import { missedOpportunities } from "./missed";
import { toOutcomes } from "./department";

export interface Idea { kind: "earlier_exit" | "filter_cost_opportunities" | "qualifiers_never_bought" | "qualifiers_bought_late"; evidence: string }

/**
 * One researcher version's after-close review of a single trading day: how today's finished recommendations turned out,
 * which moves that finished today it missed and why, the two qualification audits, and whether selling sooner would have paid.
 * It only reads; every idea it raises has to be replayed as a new version before it can change anything.
 */
export function dailyReview(input: { date: string; trades: readonly ResearchTrade[]; market: Market; decisions?: readonly Decision[]; horizonSessions: number; targetGain: number }) {
  const { date, trades, market, horizonSessions, targetGain } = input;
  const today = market.sessions.indexOf(date);
  if (today < 0) throw new Error(`${date} is not a session in the supplied history`);
  const known = trades.filter((t) => t.entryDate <= date);
  const closedToday = known.filter((t) => t.status === "closed" && t.exitDate === date)
    .map((t) => ({ ticker: t.ticker, entryDate: t.entryDate, netReturn: t.netReturn, cameTrue: t.netReturn > 0, exitReason: t.exitReason }));
  const decisions = (input.decisions ?? []).filter((d) => d.date <= date);
  const reasons = new Map(decisions.map((d) => [`${d.ticker}|${d.date}`, d.reason]));
  const missed = missedOpportunities(market, toOutcomes(known), horizonSessions, targetGain,
    { startIndexes: [today - horizonSessions], reasonAt: (ticker, day) => reasons.get(`${ticker}|${day}`) });
  const late = delayedPurchases(decisions, market.sessions).filter((d) => d.bought === date);
  const never = neverPurchased(decisions);
  const exits = earlierExitStudy(known.filter((t) => t.status === "closed" && t.exitDate! <= date));
  const ideas: Idea[] = [];
  if (exits.best) ideas.push({ kind: "earlier_exit", evidence: `selling at the close of session ${exits.best.session} would have averaged ${(exits.best.improvement * 100).toFixed(2)} points more per trade across ${exits.trades} finished trades` });
  const why: Record<string, number> = {};
  for (const m of missed.missed) if (m.reason) why[m.reason] = (why[m.reason] ?? 0) + 1;
  const worst = Object.entries(why).sort((a, b) => b[1] - a[1])[0];
  if (worst) ideas.push({ kind: "filter_cost_opportunities", evidence: `${worst[1]} of ${missed.missed.length} missed moves finishing today were turned away by "${worst[0]}"` });
  if (never.length) ideas.push({ kind: "qualifiers_never_bought", evidence: `${never.length} stocks have qualified at least three times without ever being bought` });
  if (late.length) ideas.push({ kind: "qualifiers_bought_late", evidence: `${late.length} stocks bought today had been qualifying for a month or more` });
  return {
    date,
    recommendations: { closedToday, cameTrue: closedToday.filter((t) => t.cameTrue).length, stillOpen: known.filter((t) => t.status === "open" || (t.exitDate !== null && t.exitDate > date)).length },
    missed, boughtAfterLongWait: late, qualifiedNeverBought: never, earlierExit: exits, ideas,
  };
}
