import { writeFile } from "node:fs/promises";
import { loadHistoryMarket, loadMarketCsv } from "../src/researchers/market";
import { d6, type ResearchTrade } from "../src/researchers/curve";
import { RESEARCHERS } from "../src/researchers/registry";
import { EVIDENCE_STATUS, STUDY_BOUNDARY, segmentStats } from "../src/researchers/segments";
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
  const researcher = process.argv[2] ?? "";
  const def = RESEARCHERS[researcher];
  if (!def) throw new Error(`Usage: researcher-run.ts <${Object.keys(RESEARCHERS).join("|")}> [--csv <daily_bars.csv> | --archive-only] --end <YYYY-MM-DD> [--out file] [--write --budget-bytes N]`);
  const csv = arg("csv"), end = arg("end");
  if (!end) throw new Error("--end is required");
  const market = csv ? await loadMarketCsv(csv, def.marketTicker, end) : await loadHistoryMarket(
    await (await import("../src/market-data/history")).openHistory({ includeDatabase: !process.argv.includes("--archive-only") }), def.marketTicker, end);

  const result = def.run(market);
  const reasons: Record<string, number> = {};
  for (const t of result.trades) reasons[t.exitReason] = (reasons[t.exitReason] ?? 0) + 1;
  const history = tradeRows(result.trades);
  // A later version carries its own comparison with the saved baseline, replayed here on the same bars; the baseline's records are not touched.
  const baseline = def.candidateOf ? RESEARCHERS[def.candidateOf]!.run(market) : null;
  const comparison = def.candidateOf && baseline ? {
    evidence_status: EVIDENCE_STATUS,
    comparison: {
      boundary: STUDY_BOUNDARY, split_rule: "closed trades by entry date; a trade entered before the boundary can finish after it; sums of trade returns are not a portfolio return",
      candidate: segmentStats(result.trades),
      baseline: { key: RESEARCHERS[def.candidateOf]!.key, total_return_net_pct: baseline.metrics["total_return_net_pct"] ?? null, max_drawdown_pct: baseline.metrics["max_drawdown_pct"] ?? null, profit_factor: baseline.metrics["profit_factor"] ?? null, ...segmentStats(baseline.trades) },
    },
  } : {};
  const records: Array<{ key: string; payload: Snapshot }> = [
    { key: `${def.key}:formula`, payload: def.formula },
    { key: `${def.key}:run`, payload: {
      methodology_version: def.version, start_date: market.sessions[0]!, end_date: market.sessions.at(-1)!, sessions: market.sessions.length,
      tickers: market.tickers.length, off_session_bars_ignored: market.offSessionBars, metrics: result.metrics, attrition: result.attrition, exit_reasons: reasons,
      point_in_time: def.pointInTime,
      unresolved_policy: "trades with a missing held-session bar or a suspected split are kept in the trade list as unresolved and excluded from the curve and metrics",
      curve_model: "equal weight across all resolved open hypothetical trades each session, index 100 at first entry, net of slippage",
      broker_orders: false, ...comparison,
      ...(result.universeMissing?.length ? { universe_tickers_without_stored_bars: result.universeMissing } : {}),
    } },
    { key: `${def.key}:curve`, payload: {
      methodology_version: def.version, columns: ["date", "index_net", "index_gross", "cumulative_return_net_pct", "drawdown_pct", "spy_cumulative_return_pct", "daily_return_net", "open_trades"],
      rows: result.points.map((p) => [p.date, p.net, p.gross, p.returnPct, p.drawdown, p.benchmark, p.daily, p.openTrades]),
    } },
    { key: `${def.key}:trades`, payload: { methodology_version: def.version, researcher: def.name, columns: [...TRADE_COLUMNS], exit_reasons: history.reasons, rows: history.rows } },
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
