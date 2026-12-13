# Archived exploratory source: reconcile_all_metrics.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. These audit scripts replay the saved V1 rule sets on the full history, including the period from July 2024, so their sweeps are not fresh validation.

SHA-256: `6284942433c51b57622b9a5785042fd52c71ffe719dda1a97f17d15426a545a1`

```typescript
import { loadMarketCsv } from "/dev-server/src/researchers/market";
import { RESEARCHERS } from "/dev-server/src/researchers/registry";

async function main() {
  console.log("Loading market...");
  const market = await loadMarketCsv("/tmp/astr/daily_bars.csv", "SPY", "2026-12-08");

  console.log("\n=========================================================================================================");
  console.log("8. RECONCILIATION: ARITHMETIC SUM OF TRADES VS COMPOUNDED PORTFOLIO P&L");
  console.log("=========================================================================================================");
  console.log(
    "Researcher".padEnd(26) +
    "Trades".padStart(7) +
    "WinRate".padStart(9) +
    "AvgWin".padStart(9) +
    "AvgLoss".padStart(10) +
    "PF".padStart(8) +
    "SumTrade%".padStart(12) +
    "Compounded%".padStart(13) +
    "MaxDD%".padStart(9)
  );
  console.log("-".repeat(105));

  for (const [key, resDef] of Object.entries(RESEARCHERS)) {
    const res = resDef.run(market);
    const closed = res.trades.filter(t => t.status === "closed");
    const wins = closed.filter(t => t.netReturn > 0);
    const losses = closed.filter(t => t.netReturn < 0);

    const wr = closed.length ? (wins.length / closed.length * 100).toFixed(1) : "0.0";
    const avgWin = wins.length ? (wins.reduce((s, t) => s + t.netReturn, 0) / wins.length * 100).toFixed(2) : "0.00";
    const avgLoss = losses.length ? (losses.reduce((s, t) => s + t.netReturn, 0) / losses.length * 100).toFixed(2) : "0.00";
    
    const grossWins = wins.reduce((s, t) => s + t.netReturn, 0);
    const grossLoss = Math.abs(losses.reduce((s, t) => s + t.netReturn, 0));
    const pf = grossLoss > 0 ? (grossWins / grossLoss).toFixed(3) : "N/A";

    const sumTradePct = (closed.reduce((s, t) => s + t.netReturn, 0) * 100).toFixed(1);
    const compoundedPct = Number(res.metrics.total_return_net_pct).toFixed(1);
    const maxDdPct = Number(res.metrics.max_drawdown_pct).toFixed(1);

    console.log(
      resDef.name.slice(0, 25).padEnd(26) +
      closed.length.toString().padStart(7) +
      (wr + "%").padStart(9) +
      (avgWin + "%").padStart(9) +
      (avgLoss + "%").padStart(10) +
      pf.padStart(8) +
      (sumTradePct + "%").padStart(12) +
      (compoundedPct + "%").padStart(13) +
      (maxDdPct + "%").padStart(9)
    );
  }
}

main().catch(console.error);

```
