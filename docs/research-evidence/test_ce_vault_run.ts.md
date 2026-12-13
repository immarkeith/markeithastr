# Archived exploratory source: test_ce_vault_run.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `99305ffc0f909ec4d38837ce79b69406e1b7f03724e43490622397b038855081`

```typescript
import { loadMarketCsv } from "/dev-server/src/researchers/market";
import { runSwingReplay } from "/dev-server/src/researchers/engine";
import { CE_V1 } from "/dev-server/src/researchers/consumer-entertainment/ce";

async function main() {
  const market = await loadMarketCsv("/tmp/astr/daily_bars.csv", "SPY", "2026-12-08");
  console.log(`Loaded full market: ${market.tickers.length} tickers, ${market.sessions.length} sessions`);

  const VAULT_START = "2024-07-01";

  // Candidate A: Mild Seasonal Filter (Skip Aug/Sep slump) + 12-session Checkpoint + 2.5x ATR + SPY>SMA200
  const CE_V2A = {
    ...CE_V1,
    key: "ce:walk-forward:v2a",
    version: "ce-v2a-skip-aug-sep",
    initialStopAtr: 2.5,
    checkpoint: () => ({ sessions: 12 }),
    prepare(base: any) {
      const orig = CE_V1.prepare(base);
      const spySma200 = new Float64Array(base.market.sessions.length);
      const spy = base.market.series[base.mi]!;
      for (let i = 0; i < spy.c.length; i++) {
        if (i < 199) { spySma200[i] = NaN; continue; }
        let sum = 0;
        for (let j = i - 199; j <= i; j++) sum += spy.c[j]!;
        spySma200[i] = sum / 200;
      }
      return { ...orig, spySma200 };
    },
    signal(ctx: any, ti: number, si: number, own: any) {
      const date = ctx.base.market.sessions[si]!;
      const month = Number(date.slice(5, 7));
      if (month === 8 || month === 9) return "seasonal_late_summer_slump";
      const spyClose = ctx.base.market.series[ctx.base.mi]!.c[si]!;
      const spy200 = ctx.spySma200[si]!;
      if (!Number.isNaN(spy200) && spyClose <= spy200) return "spy_below_sma200";
      return CE_V1.signal(ctx, ti, si, own);
    }
  };

  // Candidate B: Full Seasonal Cycle Focus (Oct-Jan Holiday + May-Jul Summer) + 12-session Checkpoint + 2.5x ATR + SPY>SMA200
  const CE_V2B = {
    ...CE_V1,
    key: "ce:walk-forward:v2b",
    version: "ce-v2b-seasonal-cycle-focus",
    initialStopAtr: 2.5,
    checkpoint: () => ({ sessions: 12 }),
    prepare(base: any) {
      const orig = CE_V1.prepare(base);
      const spySma200 = new Float64Array(base.market.sessions.length);
      const spy = base.market.series[base.mi]!;
      for (let i = 0; i < spy.c.length; i++) {
        if (i < 199) { spySma200[i] = NaN; continue; }
        let sum = 0;
        for (let j = i - 199; j <= i; j++) sum += spy.c[j]!;
        spySma200[i] = sum / 200;
      }
      return { ...orig, spySma200 };
    },
    signal(ctx: any, ti: number, si: number, own: any) {
      const date = ctx.base.market.sessions[si]!;
      const month = Number(date.slice(5, 7));
      const isPeakSeason = (month >= 5 && month <= 7) || month >= 10 || month === 1;
      if (!isPeakSeason) return "off_season_window";
      const spyClose = ctx.base.market.series[ctx.base.mi]!.c[si]!;
      const spy200 = ctx.spySma200[si]!;
      if (!Number.isNaN(spy200) && spyClose <= spy200) return "spy_below_sma200";
      return CE_V1.signal(ctx, ti, si, own);
    }
  };

  function audit(label: string, rules: any) {
    const res = runSwingReplay(market, rules);
    const closed = res.trades.filter(t => t.status === "closed");
    const devTrades = closed.filter(t => t.entryDate < VAULT_START);
    const vaultTrades = closed.filter(t => t.entryDate >= VAULT_START);

    function calcMetrics(subset: typeof closed, name: string) {
      const wins = subset.filter(t => t.netReturn > 0);
      const losses = subset.filter(t => t.netReturn <= 0);
      const sumW = wins.reduce((acc, t) => acc + t.netReturn, 0);
      const sumL = Math.abs(losses.reduce((acc, t) => acc + t.netReturn, 0));
      const pf = sumL > 0 ? sumW / sumL : 99;
      const winRate = subset.length > 0 ? wins.length / subset.length * 100 : 0;
      const avgWin = wins.length > 0 ? sumW / wins.length * 100 : 0;
      const avgLoss = losses.length > 0 ? -sumL / losses.length * 100 : 0;
      const ext = subset.filter(t => t.extended).length;
      console.log(`  [${name.padEnd(8)}] Trades=${subset.length.toString().padStart(4)}, WinRate=${winRate.toFixed(1)}%, PF=${pf.toFixed(3)}, AvgWin=${avgWin.toFixed(1)}%, AvgLoss=${avgLoss.toFixed(1)}%, Extended=${ext}`);
    }

    console.log(`\n================================================================================`);
    console.log(`${label}`);
    console.log(`================================================================================`);
    calcMetrics(devTrades, "DEV");
    calcMetrics(vaultTrades, "VAULT");
    calcMetrics(closed, "ALL");
    console.log(`Total Return Net: ${res.metrics.total_return_net_pct}%, Max Drawdown: ${res.metrics.max_drawdown_pct}%`);
  }

  audit("V1 BASELINE (Price-only, 7-day checkpoint, 2.0x ATR)", CE_V1);
  audit("V2A: MILD SEASONAL FILTER (Skip Aug/Sep + 12-session CP + 2.5x ATR + SPY>SMA200)", CE_V2A);
  audit("V2B: FULL SEASONAL CYCLE FOCUS (Peak Seasons + 12-session CP + 2.5x ATR + SPY>SMA200)", CE_V2B);
}

main().catch(console.error);

```
