# Archived exploratory source: test_popular_vault_run.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `05d8e1351bfdecce073b00a95aa5844aea3e7e315cba428cee1f68af412c8a2a`

```typescript
import { loadMarketCsv } from "/dev-server/src/researchers/market";
import { runSwingReplay } from "/dev-server/src/researchers/engine";
import { POPULAR_V1, popularCheckpoint } from "/dev-server/src/researchers/popular/popular";

async function main() {
  // Load full market through latest date
  const market = await loadMarketCsv("/tmp/astr/daily_bars.csv", "SPY", "2026-12-08");
  console.log(`Loaded full market: ${market.tickers.length} tickers, ${market.sessions.length} sessions`);

  const VAULT_START = "2024-07-01";

  // Define Frozen Candidate V2
  const POPULAR_V2 = {
    ...POPULAR_V1,
    key: "popular:walk-forward:v2",
    version: "popular-v2-emerging-attention",
    initialStopAtr: 2.5,
    exitSignal: undefined, // remove premature fading attention exit; use price-based trailing ATR & checkpoint
    signal(ctx: any, ti: number, si: number, own: any) {
      const s = ctx.base.market.series[ti]!, x = ctx.ind[ti]!;
      const c = s.c[si]!, p5 = s.c[si - 5]!;
      const normal = x.avgDollar[si - 1]!;
      // 1. Climax Surge Filter: avoid exhaustion spikes > 7.0x normal
      if (!Number.isNaN(normal) && normal > 0) {
        const surge = x.dollar[si]! / normal;
        if (surge > 7.0) return "climax_surge_filter";
      }
      // 2. Exhaustion Run Filter: avoid stocks that already spiked > 8% in prior 5 sessions
      if (!Number.isNaN(p5) && c / p5 - 1 > 0.08) return "exhausted_hype_filter";
      return POPULAR_V1.signal(ctx, ti, si, own);
    }
  };

  function audit(label: string, rules: any) {
    const res = runSwingReplay(market, rules);
    const closed = res.trades.filter(t => t.status === "closed");
    
    // Split into Dev and Vault by buy_date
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
  }

  audit("V1 BASELINE", POPULAR_V1);
  audit("V2 FROZEN CANDIDATE (Emerging Attention + 2.5x ATR + No Fading Premature Exit)", POPULAR_V2);
}

main().catch(console.error);

```
