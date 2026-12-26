import type { Market } from "../market";
import type { ResearchTrade } from "../curve";
import { delayedPurchases, neverPurchased, stillWaiting, type Decision } from "./audits";
import { reviewDiscoveries, type Discovery } from "./discovery";
import { earlierExitStudy } from "./exits";
import { missedOpportunities } from "./missed";
import { toOutcomes } from "./department";

export interface Idea { kind: "earlier_exit" | "filter_cost_opportunities" | "qualifiers_never_bought" | "qualifiers_bought_late" | "qualifiers_still_waiting" | "smaller_or_faster_moves_missed"; evidence: string }

/**
 * One researcher version's after-close review of a single trading day: how today's finished recommendations turned out,
 * which moves that finished today it missed and why, the two qualification audits, and whether selling sooner would have paid.
 * It only reads; every idea it raises has to be replayed as a new version before it can change anything, and nothing it
 * reports removes a stock from research. "Profitable" here is the win-rate measure; forecast accuracy is scored separately.
 */
export function dailyReview(input: {
  date: string; trades: readonly ResearchTrade[]; market: Market; decisions?: readonly Decision[]; horizonSessions: number; targetGain: number;
  /** Stocks this researcher looks at, when it does not look at the whole market. */
  universe?: ReadonlySet<string>;
  /** Same-session researchers decide at the next open, so the decision explaining a missed move is dated one session after its starting close. */
  decisionLagSessions?: number;
  /** Moves found at today's close by the department's discovery scan: smaller, faster and consecutive-gain moves as well as reference ones. */
  discoveries?: readonly Discovery[];
}) {
  const { date, trades, market, horizonSessions, targetGain } = input;
  const today = market.sessions.indexOf(date);
  if (today < 0) throw new Error(`${date} is not a session in the supplied history`);
  const known = trades.filter((t) => t.entryDate <= date);
  const closedToday = known.filter((t) => t.status === "closed" && t.exitDate === date)
    .map((t) => ({ ticker: t.ticker, entryDate: t.entryDate, netReturn: t.netReturn, profitable: t.netReturn > 0, exitReason: t.exitReason }));
  const decisions = (input.decisions ?? []).filter((d) => d.date <= date);
  const reasons = new Map(decisions.map((d) => [`${d.ticker}|${d.date}`, d.reason]));
  const lag = input.decisionLagSessions ?? 0, sessionAt = new Map(market.sessions.map((d, i) => [d, i]));
  const exclude = input.universe ? new Set(market.tickers.filter((t) => !input.universe!.has(t))) : undefined;
  const missed = missedOpportunities(market, toOutcomes(known), horizonSessions, targetGain, { startIndexes: [today - horizonSessions], ...(exclude ? { exclude } : {}),
    reasonAt: (ticker, day) => reasons.get(`${ticker}|${market.sessions[sessionAt.get(day)! + lag]}`) });
  const late = delayedPurchases(decisions, market.sessions).filter((d) => d.bought === date);
  const never = neverPurchased(decisions, market.sessions);
  const waiting = stillWaiting(decisions, market.sessions, date);
  const discovery = reviewDiscoveries(input.discoveries ?? [], toOutcomes(known), { ...(input.universe ? { universe: input.universe } : {}),
    reasonAt: (ticker, day) => reasons.get(`${ticker}|${market.sessions[sessionAt.get(day)! + lag]}`) });
  const exits = earlierExitStudy(known.filter((t) => t.status === "closed" && t.exitDate! <= date));
  const ideas: Idea[] = [];
  if (exits.best) ideas.push({ kind: "earlier_exit", evidence: `selling at the close of session ${exits.best.session} would have averaged ${(exits.best.improvement * 100).toFixed(2)} points more per trade across ${exits.trades} finished trades` });
  const why: Record<string, number> = {};
  for (const m of missed.missed) if (m.reason) why[m.reason] = (why[m.reason] ?? 0) + 1;
  const worst = Object.entries(why).sort((a, b) => b[1] - a[1])[0];
  if (worst) ideas.push({ kind: "filter_cost_opportunities", evidence: `${worst[1]} of ${missed.missed.length} missed moves finishing today were turned away by "${worst[0]}"` });
  if (never.length) ideas.push({ kind: "qualifiers_never_bought", evidence: `${never.length} stocks have qualified on at least three separate occasions without ever being bought` });
  if (late.length) ideas.push({ kind: "qualifiers_bought_late", evidence: `${late.length} stocks bought today had been qualifying for a month or more (${late.filter((d) => d.formal).length} for two months or more)` });
  if (waiting.length) ideas.push({ kind: "qualifiers_still_waiting", evidence: `${waiting.length} stocks have been qualifying for a month or more without being bought (${waiting.filter((d) => d.formal).length} for two months or more)` });
  const quiet = discovery.missed.filter((d) => d.tier === "smaller" || d.faster || d.accumulated).length;
  if (quiet) ideas.push({ kind: "smaller_or_faster_moves_missed", evidence: `${quiet} moves found today that were smaller than the reference move, faster than the reference holding time, or built from consecutive gains were not held` });
  return {
    date,
    recommendations: { closedToday, profitable: closedToday.filter((t) => t.profitable).length, stillOpen: known.filter((t) => t.status === "open" || (t.exitDate !== null && t.exitDate > date)).length },
    missed, discovery, boughtAfterLongWait: late, stillWaiting: waiting, qualifiedNeverBought: never, earlierExit: exits, ideas,
  };
}
