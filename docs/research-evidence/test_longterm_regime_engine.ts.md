# Archived exploratory source: test_longterm_regime_engine.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `97576af8bfb6435f5695febd229b38e9c3af5a7eb608e618222ac06a87af366d`

```typescript
import { loadMarketCsv } from "/dev-server/src/researchers/market";
import { runSwingReplay } from "/dev-server/src/researchers/engine";
import { LONG_TERM_V1 } from "/dev-server/src/researchers/long-term/long-term";
import { rollMean } from "/dev-server/src/researchers/indicators";

async function main() {
  const market = await loadMarketCsv("/tmp/astr/daily_bars.csv", "SPY", "2024-06-28");
  const mi = market.tickers.indexOf("SPY");
  const spyC = market.series[mi]!.c;
  const spySma200 = rollMean(spyC, 200);
  const spySma50 = rollMean(spyC, 50);

  // Variant A: Baseline V1 (2.5x ATR, no SPY trend filter)
  // Variant B: 3.5x ATR, no SPY trend filter
  // Variant C: 3.5x ATR + SPY > SMA200 filter
  // Variant D: 3.5x ATR + SPY > SMA50 && SMA50 > SMA200 (Strong market uptrend)

  for (const [label, stopAtr, spyCheck] of [
    ["V1 Baseline (2.5x ATR)", 2.5, "none"],
    ["Variant B: 3.5x ATR Stop", 3.5, "none"],
    ["Variant C: 3.5x ATR + SPY > SMA200", 3.5, "sma200"],
    ["Variant D: 3.5x ATR + SPY Bull (C>50>200)", 3.5, "strong"],
    ["Variant E: 3.0x ATR + SPY > SMA200", 3.0, "sma200"],
  ] as const) {
    const rules = {
      ...LONG_TERM_V1,
      initialStopAtr: stopAtr,
      signal(ctx: any, ti: number, si: number) {
        if (spyCheck === "sma200") {
          const sC = spyC[si]!, s200 = spySma200[si]!;
          if (Number.isNaN(s200) || sC < s200) return "market_not_in_uptrend";
        } else if (spyCheck === "strong") {
          const sC = spyC[si]!, s50 = spySma50[si]!, s200 = spySma200[si]!;
          if (Number.isNaN(s200) || !(sC > s50 && s50 > s200)) return "market_not_in_strong_uptrend";
        }
        return LONG_TERM_V1.signal(ctx, ti, si);
      }
    };
    const res = runSwingReplay(market, rules);
    const m = res.metrics;
    console.log(`${label.padEnd(42)}: Trades=${m.closed_trades}, WinRate=${Number(m.win_rate_pct).toFixed(1)}%, PF=${Number(m.profit_factor).toFixed(3)}, NetRet=${Number(m.total_return_net_pct).toFixed(2)}%, AvgWin=${Number(m.average_win_pct).toFixed(1)}%, AvgLoss=${Number(m.average_loss_pct).toFixed(1)}%, MaxDD=${Number(m.max_drawdown_pct).toFixed(1)}%`);
  }
}

main().catch(console.error);

```
