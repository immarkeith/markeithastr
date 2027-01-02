import type { ReplayRecord } from "../backtest-types";
import type { ResearchTrade } from "../../researchers/curve";
import type { Decision } from "../../researchers/universal/audits";
import type { Trade } from "./types";

/**
 * The Sports replay already saves every evaluation it makes; this reads those records as the decisions the daily audits need,
 * without changing the replay. Two setups can look at one stock on one day, so they are merged: bought if either was bought,
 * otherwise qualified if either qualified.
 */
export function sportsDecisions(records: readonly ReplayRecord[]): Decision[] {
  const merged = new Map<string, Decision>();
  for (const r of records) {
    if (r.category !== "evaluations") continue;
    const reason = String(r.payload["decision"]), ticker = String(r.payload["ticker"]), date = String(r.payload["signal_date"]);
    const bought = reason === "qualified", qualified = reason.startsWith("qualified");
    const rawScore = r.payload["curved_grade"], parsedScore = typeof rawScore === "string" || typeof rawScore === "number" ? Number(rawScore) : null;
    const score = parsedScore !== null && Number.isFinite(parsedScore) ? parsedScore : null;
    const next: Decision = { ticker, date, qualified, bought, reason: bought ? "bought" : reason, ...(score === null ? {} : { score }) };
    const key = `${ticker}|${date}`, held = merged.get(key);
    if (!held || (next.bought && !held.bought) || (next.qualified && !held.qualified) || (held.score === undefined && next.score !== undefined)) merged.set(key, next);
  }
  return [...merged.values()];
}

/** Sports trades in the shape the shared review reads. Every held close is valued after the selling cost, as the other researchers' are. */
export function sportsReviewTrades(trades: readonly Trade[], slippagePerSide: number): Array<ResearchTrade & { tag: string }> {
  return trades.map((t) => ({
    ticker: t.ticker, tag: t.setup, signalDate: t.signalDate, entryDate: t.entryDate, entryPrice: t.entryOpen, initialStop: t.initialStop, checkpointDate: null,
    exitDate: t.exitDate, exitPrice: t.exitPrice, exitReason: t.exitReason, status: t.missingBarDates.length ? "unresolved" : t.exitDate === null ? "open" : "closed",
    extended: t.extended, activationDate: t.activationDate, sessions: t.actualSessions, grossReturn: t.grossReturn, netReturn: t.netReturn, score: Number.NaN,
    marks: t.marks.map((m, i) => (t.exitDate !== null && i === t.marks.length - 1 ? m : [m[0], m[1], m[1] * (1 - slippagePerSide)] as [string, number, number])),
  }));
}
