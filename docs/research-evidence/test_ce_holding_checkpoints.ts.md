# Archived exploratory source: test_ce_holding_checkpoints.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `4a789d669cc0a5024d7430fc63b0f2536e66fa02c319b50e921a1fa355d77b17`

```typescript
import { loadMarketCsv } from "/dev-server/src/researchers/market";
import { runSwingReplay } from "/dev-server/src/researchers/engine";
import { CE_V1 } from "/dev-server/src/researchers/consumer-entertainment/ce";

async function main() {
  const market = await loadMarketCsv("/tmp/astr/daily_bars.csv", "SPY", "2024-06-28");

  function test(label: string, rules: any) {
    const res = runSwingReplay(market, rules);
    const m = res.metrics;
    console.log(`${label.padEnd(52)}: Closed=${m.closed_trades}, WinRate=${Number(m.win_rate_pct).toFixed(1)}%, PF=${Number(m.profit_factor).toFixed(3)}, NetRet=${Number(m.total_return_net_pct).toFixed(2)}%, AvgWin=${Number(m.average_win_pct).toFixed(1)}%, AvgLoss=${Number(m.average_loss_pct).toFixed(1)}%, MaxDD=${Number(m.max_drawdown_pct).toFixed(1)}%, Ext=${m.extended_trades}`);
  }

  test("V1 Baseline (7 calendar days ~ 5 sessions)", CE_V1);
  test("Fixed 10 Sessions Checkpoint (2 weeks)", { ...CE_V1, checkpoint: () => ({ sessions: 10 }) });
  test("Fixed 15 Sessions Checkpoint (3 weeks)", { ...CE_V1, checkpoint: () => ({ sessions: 15 }) });
  test("Fixed 20 Sessions Checkpoint (4 weeks)", { ...CE_V1, checkpoint: () => ({ sessions: 20 }) });
  test("Fixed 25 Sessions Checkpoint (5 weeks)", { ...CE_V1, checkpoint: () => ({ sessions: 25 }) });
}

main().catch(console.error);

```
