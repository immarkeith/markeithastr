/** Shared, researcher-independent P&L maths: each researcher keeps its own curve; nothing is blended. */
export interface ResearchTrade {
  ticker: string;
  signalDate: string;
  entryDate: string;
  entryPrice: number;
  initialStop: number;
  checkpointDate: string | null;
  exitDate: string | null;
  exitPrice: number | null;
  exitReason: string;
  status: "closed" | "open" | "unresolved";
  extended: boolean;
  activationDate: string | null;
  sessions: number;
  grossReturn: number;
  netReturn: number;
  score: number;
  expectedNet: number;
  /** [date, gross value, net value] per held session, per one share. */
  marks: Array<[string, number, number]>;
}

export const d6 = (v: number) => v.toFixed(6);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const pct = (v: number | null) => (v === null ? null : d6(v * 100));

export interface CurvePoint { date: string; net: string; gross: string; returnPct: string; drawdown: string; benchmark: string | null; daily: string; openTrades: number }

/**
 * Equal weight across every resolved hypothetical trade open that session, index 100 at the first entry, net of slippage.
 * Unresolved trades stay in the audit counts but never enter the curve or the performance metrics.
 */
export function buildCurve(trades: ResearchTrade[], sessions: string[], marketClose: (date: string) => number | null, slippage: number) {
  const resolved = trades.filter((t) => t.status !== "unresolved");
  const daily = new Map<string, Array<{ gross: number; net: number }>>();
  for (const trade of resolved) {
    let prevGross = trade.entryPrice, prevNet = trade.entryPrice * (1 + slippage);
    for (const [date, g, n] of trade.marks) {
      const list = daily.get(date) ?? [];
      list.push({ gross: g / prevGross - 1, net: n / prevNet - 1 });
      daily.set(date, list);
      prevGross = g; prevNet = n;
    }
  }
  const first = resolved.map((t) => t.entryDate).sort()[0] ?? null;
  const curveSessions = first ? sessions.filter((d) => d >= first) : [];
  const priorSession = first ? sessions[sessions.indexOf(first) - 1] : undefined;
  const spyStart = priorSession ? marketClose(priorSession) : null;
  let netIndex = 1, grossIndex = 1, peak = 1, maxDd = 0, exposed = 0, peakConcurrent = 0, spyPeak = 0, spyMaxDd = 0, spyEnd: number | null = null;
  const points: CurvePoint[] = [];
  for (const date of curveSessions) {
    const list = daily.get(date) ?? [];
    const avgNet = list.length ? list.reduce((a, x) => a + x.net, 0) / list.length : 0;
    const avgGross = list.length ? list.reduce((a, x) => a + x.gross, 0) / list.length : 0;
    netIndex *= 1 + avgNet; grossIndex *= 1 + avgGross;
    peak = Math.max(peak, netIndex); maxDd = Math.max(maxDd, 1 - netIndex / peak);
    if (list.length) exposed++;
    peakConcurrent = Math.max(peakConcurrent, list.length);
    const spy = marketClose(date);
    if (spy !== null) { spyEnd = spy; spyPeak = Math.max(spyPeak, spy); spyMaxDd = Math.max(spyMaxDd, 1 - spy / spyPeak); }
    points.push({
      date, net: d6(netIndex * 100), gross: d6(grossIndex * 100), returnPct: d6((netIndex - 1) * 100),
      drawdown: d6((1 - netIndex / peak) * 100), benchmark: spyStart && spy !== null ? d6((spy / spyStart - 1) * 100) : null,
      daily: d6(avgNet), openTrades: list.length,
    });
  }
  const closed = resolved.filter((t) => t.status === "closed");
  const wins = closed.filter((t) => t.netReturn > 0), losses = closed.filter((t) => t.netReturn <= 0);
  const sumW = wins.reduce((a, t) => a + t.netReturn, 0), sumL = -losses.reduce((a, t) => a + t.netReturn, 0);
  const metrics = {
    trades: trades.length, verified_trades: resolved.length, unresolved_trades: trades.length - resolved.length,
    closed_trades: closed.length, open_at_end: resolved.length - closed.length,
    total_return_net_pct: d6((netIndex - 1) * 100), total_return_gross_pct: d6((grossIndex - 1) * 100),
    max_drawdown_pct: d6(maxDd * 100), profit_factor: sumL > 0 ? d6(sumW / sumL) : null,
    win_rate_pct: closed.length ? d6((wins.length / closed.length) * 100) : null,
    average_trade_net_pct: pct(mean(closed.map((t) => t.netReturn))),
    average_win_pct: pct(mean(wins.map((t) => t.netReturn))), average_loss_pct: pct(mean(losses.map((t) => t.netReturn))),
    average_friction_pct: pct(mean(closed.map((t) => t.grossReturn - t.netReturn))),
    spy_buy_and_hold_pct: spyStart && spyEnd !== null ? d6((spyEnd / spyStart - 1) * 100) : null, spy_max_drawdown_pct: d6(spyMaxDd * 100),
    exposure_rate_pct: curveSessions.length ? d6((exposed / curveSessions.length) * 100) : null, peak_concurrent_trades: peakConcurrent,
    average_actual_sessions: mean(resolved.map((t) => t.sessions)) === null ? null : d6(mean(resolved.map((t) => t.sessions))!),
    extended_trades: resolved.filter((t) => t.extended).length, curve_start: first,
  };
  return { points, metrics };
}
