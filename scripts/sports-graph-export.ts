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
