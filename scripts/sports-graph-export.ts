import { writeFile } from "node:fs/promises";
import { SportsResearchStore } from "../src/sports-research/supabase-store";

// Trusted offline export only. The browser receives no database credentials or raw evidence.
const key = "sports-continuous:walk-forward:v1";
const store = new SportsResearchStore();
const [rows, run, formula] = await Promise.all([
  store.list("pnl"), store.get("runs", `${key}:run`),
  store.get("formulas", `${key}:formula:sports-continuous-v1`),
]);
if (!run || !formula) throw new Error("Saved canonical run or formula missing");
const points = rows.filter((row) => row.record_key.startsWith(`${key}:pnl:`)).map(({ payload }) => ({
  date: payload["bar_date"], net: payload["index_net"], gross: payload["index_gross"],
  returnPct: payload["cumulative_return_net_pct"], drawdown: payload["drawdown_pct"],
  benchmark: payload["spy_cumulative_return_pct"], daily: payload["daily_return_net"],
  openTrades: payload["open_trades"],
})).sort((a, b) => String(a.date).localeCompare(String(b.date)));
if (!points.length || points.some((point, i) => !point.date || (i > 0 && point.date === points[i - 1]?.date))) throw new Error("Empty or duplicate canonical curve");
const metrics = run.payload["metrics"];
if (!metrics || typeof metrics !== "object" || Array.isArray(metrics)) throw new Error("Saved metrics missing");
const last = points.at(-1);
if (!last || Math.abs(Number(last.returnPct) - Number(metrics["total_return_net_pct"])) > 0.00001) throw new Error("Saved curve does not reconcile with run summary");
await writeFile("public/data/sports-baseline.json", JSON.stringify({
  key, methodology: run.payload["methodology_version"], asOf: run.payload["end_date"],
  universe: run.payload["universe_size"], metrics, formula: formula.payload, points,
}));
console.log(`Exported ${points.length} saved P&L points; terminal net return reconciled. No database writes.`);

const holdings = (await store.list("holdings")).filter(row => row.record_key.startsWith(`${key}:trade:`));
const trades = holdings.filter(row => row.payload["canonical_curve_included"] === true).map(({record_key, payload: p}) => ({
  recordKey: record_key, runKey: key, researcher: "Sports Researcher", ticker: p["ticker"],
  buyDate: p["entry_date"], exitDate: p["exit_date"], tradingDaysHeld: p["actual_sessions"],
  calendarDaysHeld: Math.round((Date.parse(String(p["exit_date"])) - Date.parse(String(p["entry_date"]))) / 86400000),
  entryPrice: p["entry_price"], exitPrice: p["exit_price"], pnlPct: p["net_return_pct"],
  exitReason: p["exit_reason"], extended: p["extended"],
})).sort((a,b) => String(a.buyDate).localeCompare(String(b.buyDate)) || String(a.ticker).localeCompare(String(b.ticker)));
if (trades.length !== Number(metrics["closed_trades"])) throw new Error("Saved trade count mismatch");
await writeFile("public/data/sports-trades.json", JSON.stringify({key, formulaVersion: "sports-continuous-v1", excluded: holdings.length - trades.length, trades}));
console.log(`Exported ${trades.length} exact saved trades; no recomputation or writes.`);
