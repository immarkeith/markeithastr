# Archived exploratory source: test_longterm_engine.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `b076a342e8ecfcac6a2361b7eced2a28c058209221f68035ca05f868144856c0`

```typescript
import { loadMarketCsv } from "/dev-server/src/researchers/market";
import { runSwingReplay } from "/dev-server/src/researchers/engine";
import { LONG_TERM_V1 } from "/dev-server/src/researchers/long-term/long-term";

async function main() {
  const market = await loadMarketCsv("/tmp/astr/daily_bars.csv", "SPY", "2024-06-28");
  console.log(`Loaded ${market.tickers.length} tickers, ${market.sessions.length} sessions`);

  for (const stopAtr of [2.0, 2.5, 3.0, 3.5, 4.0]) {
    const rules = { ...LONG_TERM_V1, initialStopAtr: stopAtr };
    const res = runSwingReplay(market, rules);
    const m = res.metrics;
    console.log(`Stop ${stopAtr.toFixed(1)}x ATR: Closed=${m.closed_trades}, WinRate=${Number(m.win_rate_pct).toFixed(1)}%, PF=${Number(m.profit_factor).toFixed(3)}, NetRet=${Number(m.total_return_net_pct).toFixed(2)}%, AvgWin=${Number(m.average_win_pct).toFixed(1)}%, AvgLoss=${Number(m.average_loss_pct).toFixed(1)}%, MaxDD=${Number(m.max_drawdown_pct).toFixed(1)}%`);
  }
}

main().catch(console.error);

```
