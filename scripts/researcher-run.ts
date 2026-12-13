import { writeFile } from "node:fs/promises";
import { loadMarketCsv } from "../src/researchers/market";
import { d6, type ResearchTrade } from "../src/researchers/curve";
import { SPIKE_V1, runSpikeReplay } from "../src/researchers/short-term/spike";
import type { Snapshot } from "../src/sports-research/storage";

// Runs one researcher over a read-only CSV copy of daily_bars. Dry run by default; --write appends the four permanent records.
function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}
export const TRADE_COLUMNS = ["ticker", "buy_date", "exit_date", "sessions_held", "entry_price", "exit_price", "net_return_pct", "exit_reason_index", "extended", "status"] as const;
/** Compact permanent history: one short row per hypothetical investment, exact decimal strings, reasons by index into exit_reasons. */
const tradeRows = (trades: ResearchTrade[]) => {
  const reasons = [...new Set(trades.map((t) => t.exitReason))].sort();
  return { reasons, rows: trades.map((t) => [t.ticker, t.entryDate, t.exitDate, t.sessions, d6(t.entryPrice), t.exitPrice === null ? null : d6(t.exitPrice),
    t.status === "unresolved" ? null : d6(t.netReturn * 100), reasons.indexOf(t.exitReason), t.extended, t.status]) };
};

async function main(): Promise<void> {
  const researcher = process.argv[2];
  if (researcher !== "short-term-spike") throw new Error("Usage: researcher-run.ts short-term-spike --csv <daily_bars.csv> --end <YYYY-MM-DD> [--out file] [--write --budget-bytes N]");
  const csv = arg("csv"), end = arg("end");
  if (!csv || !end) throw new Error("--csv and --end are required");
  const cfg = SPIKE_V1;
  const market = await loadMarketCsv(csv, cfg.marketTicker, end);
  const result = runSpikeReplay(market, cfg);
  const reasons: Record<string, number> = {};
  for (const t of result.trades) reasons[t.exitReason] = (reasons[t.exitReason] ?? 0) + 1;
  const history = tradeRows(result.trades);
  const records: Array<{ key: string; payload: Snapshot }> = [
    { key: `${cfg.key}:formula`, payload: {
      researcher: "Short-Term Spike Researcher", methodology_version: cfg.version, lifecycle: "starter_baseline_hypothesis",
      formula: "S = 0.30M + 0.25V + 0.20H + 0.15B + 0.10R, each factor on 0-100",
      weights: { ...cfg.weights },
      factors: {
        M: "clip(((close/close[-3]-1) - 0.3*(close/close[-10]-1)) / 0.10 * 100)",
        V: "clip((volume / 20-session average volume including today) / 3 * 100)",
        H: "percentage of this researcher's own earlier closed trades in the same stock that were net winners, known at the signal close; with fewer than the minimum it is omitted and S = (0.30M+0.25V+0.15B+0.10R)/0.80",
        B: "100 * (0.5 * position of close in the 20-session high-low range + 0.5 * position of close in the day's range)",
        R: "clip(((5-session return - SPY 5-session return) + 0.05) / 0.15 * 100)",
      },
      filters: { min_price: cfg.minPrice, min_volume: cfg.minVolume, min_relative_volume: cfg.minRelativeVolume, min_atr_pct: cfg.minAtrPct, min_momentum_acceleration: cfg.minMomentumAcceleration, close_above_open: true, no_suspected_split_within_sessions: cfg.splitLookbackSessions },
      score_threshold: cfg.scoreThreshold, min_prior_outcomes_for_H: cfg.minPriorOutcomes,
      entry: "next session open after the signal close; every qualifier is an independent hypothetical trade; no cash or slot limits; one open trade per stock",
      initial_stop: `entry - ${cfg.initialStopAtr} x 14-session average true range at the signal close; gap opens fill at the open`,
      checkpoint: `first session on or after entry date + ${cfg.checkpointCalendarDays} calendar days; not a forced exit`,
      extension: `in profit and close at or above its 5-session average: hold on, stop immediately raised to max(prior stop, entry x ${cfg.breakevenLock}, highest high - ${cfg.extensionStopAtr} x ATR14) and only ever raised afterwards; otherwise exit at the next session open`,
      friction: `${cfg.slippagePerSide} slippage per side; $0 commissions`,
      atr: "simple 14-session average of true range", warmup_sessions: cfg.warmupSessions,
      data_limits: "daily raw unadjusted bars only; intraday order of stop and high is unknown, stops are assumed to trigger when the session low reaches them; no news, float or sector inputs in V1",
      broker_orders: false,
    } },
    { key: `${cfg.key}:run`, payload: {
      methodology_version: cfg.version, start_date: market.sessions[0]!, end_date: market.sessions.at(-1)!, sessions: market.sessions.length,
      tickers: market.tickers.length, off_session_bars_ignored: market.offSessionBars, metrics: result.metrics, attrition: result.attrition, exit_reasons: reasons,
      point_in_time: "signals at close t use sessions <= t; entries at open t+1; H uses only this researcher's trades already closed by close t",
      unresolved_policy: "trades with a missing held-session bar or a suspected split are kept in the trade list as unresolved and excluded from the curve and metrics",
      curve_model: "equal weight across all resolved open hypothetical trades each session, index 100 at first entry, net of slippage",
      broker_orders: false,
    } },
    { key: `${cfg.key}:curve`, payload: {
      methodology_version: cfg.version, columns: ["date", "index_net", "index_gross", "cumulative_return_net_pct", "drawdown_pct", "spy_cumulative_return_pct", "daily_return_net", "open_trades"],
      rows: result.points.map((p) => [p.date, p.net, p.gross, p.returnPct, p.drawdown, p.benchmark, p.daily, p.openTrades]),
    } },
    { key: `${cfg.key}:trades`, payload: { methodology_version: cfg.version, researcher: "Short-Term Spike Researcher", columns: [...TRADE_COLUMNS], exit_reasons: history.reasons, rows: history.rows } },
  ];
  const bytes = records.map((r) => JSON.stringify(r.payload).length);
  const out = arg("out");
  if (out) await writeFile(out, JSON.stringify(records));
  const summary = { researcher, sessions: market.sessions.length, tickers: market.tickers.length, metrics: result.metrics, attrition: result.attrition, exit_reasons: reasons, record_bytes: bytes };
  if (!process.argv.includes("--write")) { console.log(JSON.stringify({ mode: "dry_run", ...summary }, null, 2)); return; }
  const budget = Number(arg("budget-bytes"));
  if (!Number.isSafeInteger(budget) || budget <= 0) throw new Error("Writes require an explicit positive --budget-bytes");
  const { ResearcherResultsStore } = await import("../src/researchers/store");
  const written = await new ResearcherResultsStore().append(records, budget);
  console.log(JSON.stringify({ mode: "append_only", ...summary, ...written }, null, 2));
}
await main();
