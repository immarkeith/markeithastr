# Archived exploratory source: test_ce_anticipation_run.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `1c1f563c18865cc92ba69552960a9cc667bf53490664c70a706518c8bafe4b26`

```typescript
import { loadMarketCsv } from "/dev-server/src/researchers/market";
import { runSwingReplay } from "/dev-server/src/researchers/engine";
import { CE_V1 } from "/dev-server/src/researchers/consumer-entertainment/ce";

async function main() {
  const market = await loadMarketCsv("/tmp/astr/daily_bars.csv", "SPY", "2026-12-08");
  const VAULT_START = "2024-07-01";

  // Pre-Holiday Anticipation Window (Oct-Nov) + Summer Window (May-Jul)
  const CE_V2_ANTICIPATION = {
    ...CE_V1,
    key: "ce:walk-forward:v2-anticipation",
    version: "ce-v2-pre-holiday-anticipation",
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
      // Focus strictly on anticipation: May-Jul (Summer) and Oct-Nov (Pre-Holiday Run-up)
      const isAnticipationWindow = (month >= 5 && month <= 7) || month === 10 || month === 11;
      if (!isAnticipationWindow) return "off_anticipation_window";
      const spyClose = ctx.base.market.series[ctx.base.mi]!.c[si]!;
      const spy200 = ctx.spySma200[si]!;
      if (!Number.isNaN(spy200) && spyClose <= spy200) return "spy_below_sma200";
      return CE_V1.signal(ctx, ti, si, own);
    }
  };

  const res = runSwingReplay(market, CE_V2_ANTICIPATION);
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

  console.log(`================================================================================`);
  console.log(`CE V2 ANTICIPATION CANDIDATE (May-Jul Summer + Oct-Nov Pre-Holiday Run-up)`);
  console.log(`================================================================================`);
  calcMetrics(devTrades, "DEV");
  calcMetrics(vaultTrades, "VAULT");
  calcMetrics(closed, "ALL");
  console.log(`Total Return Net: ${res.metrics.total_return_net_pct}%, Max Drawdown: ${res.metrics.max_drawdown_pct}%`);
}

main().catch(console.error);

```
