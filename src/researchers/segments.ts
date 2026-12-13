import { d6, type ResearchTrade } from "./curve";

/** Entries before this date were the development period of the 2026 studies; later entries were already looked at then, so they are not fresh validation. */
export const STUDY_BOUNDARY = "2024-07-01";
export const EVIDENCE_STATUS = "Version 2 candidate, Experimental. Its rules came from studies of this same history, and the period from 2024-07-01 was already examined during those studies, so no part of this run is fresh validation. Not approved for live trading.";

function stats(trades: ResearchTrade[]) {
  const wins = trades.filter((t) => t.netReturn > 0), losses = trades.filter((t) => t.netReturn <= 0);
  const sumW = wins.reduce((a, t) => a + t.netReturn, 0), sumL = -losses.reduce((a, t) => a + t.netReturn, 0);
  return {
    closed_trades: trades.length,
    win_rate_pct: trades.length ? d6((wins.length / trades.length) * 100) : null,
    profit_factor: sumL > 0 ? d6(sumW / sumL) : null,
    average_trade_net_pct: trades.length ? d6(((sumW - sumL) / trades.length) * 100) : null,
    sum_of_trade_returns_pct: d6((sumW - sumL) * 100),
  };
}
/** Closed trades split by entry date. Sums of trade returns are not a portfolio return. */
export function segmentStats(trades: ResearchTrade[], boundary: string = STUDY_BOUNDARY) {
  const closed = trades.filter((t) => t.status === "closed");
  return { entries_before_boundary: stats(closed.filter((t) => t.entryDate < boundary)), entries_from_boundary: stats(closed.filter((t) => t.entryDate >= boundary)) };
}
