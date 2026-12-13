# Archived exploratory source: test_popular_holding_checkpoints.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `4a0b92e3c1b76f2eb4f20f471ebc9212b73b5e9ea3231d100cec160c6bacedbf`

```typescript
import { loadMarketCsv } from "/dev-server/src/researchers/market";
import { runSwingReplay } from "/dev-server/src/researchers/engine";
import { POPULAR_V1 } from "/dev-server/src/researchers/popular/popular";

async function main() {
  const market = await loadMarketCsv("/tmp/astr/daily_bars.csv", "SPY", "2024-06-28");

  function test(label: string, rules: any) {
    const res = runSwingReplay(market, rules);
    const m = res.metrics;
    console.log(`${label.padEnd(52)}: Closed=${m.closed_trades}, WinRate=${Number(m.win_rate_pct).toFixed(1)}%, PF=${Number(m.profit_factor).toFixed(3)}, NetRet=${Number(m.total_return_net_pct).toFixed(2)}%, AvgWin=${Number(m.average_win_pct).toFixed(1)}%, AvgLoss=${Number(m.average_loss_pct).toFixed(1)}%, MaxDD=${Number(m.max_drawdown_pct).toFixed(1)}%, Ext=${m.extended_trades}`);
  }

  // Base rule set: Exhaustion filter (prior 5d <= 8%) + 2.5x ATR stop + Surge <= 7x + no premature exitSignal
  const baseRules = {
    ...POPULAR_V1,
    initialStopAtr: 2.5,
    exitSignal: undefined,
    signal(ctx: any, ti: number, si: number, own: any) {
      const s = ctx.base.market.series[ti]!, x = ctx.ind[ti]!;
      const c = s.c[si]!, p5 = s.c[si - 5]!;
      const normal = x.avgDollar[si - 1]!;
      if (!Number.isNaN(normal) && normal > 0) {
        const surge = x.dollar[si]! / normal;
        if (surge > 7.0) return "climax_surge";
      }
      if (!Number.isNaN(p5) && c / p5 - 1 > 0.08) return "exhausted_hype";
      return POPULAR_V1.signal(ctx, ti, si, own);
    }
  };

  test("Adaptive Checkpoint (V1 rule: 21d -> avg winner)", baseRules);
  test("Fixed 10 Sessions Checkpoint (2 weeks)", { ...baseRules, checkpoint: () => ({ sessions: 10 }) });
  test("Fixed 15 Sessions Checkpoint (3 weeks)", { ...baseRules, checkpoint: () => ({ sessions: 15 }) });
  test("Fixed 20 Sessions Checkpoint (4 weeks)", { ...baseRules, checkpoint: () => ({ sessions: 20 }) });
  test("Fixed 25 Sessions Checkpoint (5 weeks)", { ...baseRules, checkpoint: () => ({ sessions: 25 }) });
  test("Fixed 30 Sessions Checkpoint (6 weeks)", { ...baseRules, checkpoint: () => ({ sessions: 30 }) });
}

main().catch(console.error);

```
