# Archived exploratory source: test_popular_engine.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `52f4e0b8b81e49473f513580f5e37cd27bc6a60b5d81bea48e50e316516e0fcf`

```typescript
import { loadMarketCsv } from "/dev-server/src/researchers/market";
import { runSwingReplay } from "/dev-server/src/researchers/engine";
import { POPULAR_V1, popularCheckpoint } from "/dev-server/src/researchers/popular/popular";

async function main() {
  const market = await loadMarketCsv("/tmp/astr/daily_bars.csv", "SPY", "2024-06-28");
  console.log(`Loaded ${market.tickers.length} tickers, ${market.sessions.length} sessions`);

  function testVariant(label: string, rules: any) {
    const res = runSwingReplay(market, rules);
    const m = res.metrics;
    console.log(`${label.padEnd(52)}: Closed=${m.closed_trades}, WinRate=${Number(m.win_rate_pct).toFixed(1)}%, PF=${Number(m.profit_factor).toFixed(3)}, NetRet=${Number(m.total_return_net_pct).toFixed(2)}%, AvgWin=${Number(m.average_win_pct).toFixed(1)}%, AvgLoss=${Number(m.average_loss_pct).toFixed(1)}%, MaxDD=${Number(m.max_drawdown_pct).toFixed(1)}%, Ext=${m.extended_trades}`);
    return res;
  }

  // 1. Baseline
  testVariant("V1 Baseline (exitSignal active)", POPULAR_V1);
  
  // 2. Without separate exitSignal (pure ATR stop + checkpoint)
  const noExitSig = { ...POPULAR_V1, exitSignal: undefined };
  testVariant("Variant A: No exitSignal (Stop + Chk only)", noExitSig);
  
  // 3. Relax exitSignal threshold to 85 (only extreme fading)
  const relaxExitSig = { ...POPULAR_V1, exitThreshold: 85 };
  testVariant("Variant B: Relaxed exitThreshold=85", relaxExitSig);

  // 4. Climax filter: max surge <= 7.0x
  const filterClimax = {
    ...POPULAR_V1,
    signal(ctx: any, ti: number, si: number, own: any) {
      const x = ctx.ind[ti]!;
      const normal = x.avgDollar[si - 1]!;
      if (!Number.isNaN(normal) && normal > 0) {
        const surge = x.dollar[si]! / normal;
        if (surge > 7.0) return "climax_exhaustion_surge";
      }
      return POPULAR_V1.signal(ctx, ti, si, own);
    }
  };
  testVariant("Variant C: Climax Filter (surge <= 7.0x)", filterClimax);

  // 5. Breakout filter: close >= 20-day high (highest close of last 20)
  const breakoutFilter = {
    ...POPULAR_V1,
    signal(ctx: any, ti: number, si: number, own: any) {
      const s = ctx.base.market.series[ti]!;
      const c = s.c[si]!;
      let high20 = -Infinity;
      for (let k = Math.max(0, si - 20); k < si; k++) {
        if (s.c[k]! > high20) high20 = s.c[k]!;
      }
      if (c < high20) return "not_at_20d_high";
      return POPULAR_V1.signal(ctx, ti, si, own);
    }
  };
  testVariant("Variant D: Breakout Filter (Close >= 20d High)", breakoutFilter);

  // 6. Market regime filter: SPY > SMA200
  const spySma200 = {
    ...POPULAR_V1,
    prepare(base: any) {
      const orig = POPULAR_V1.prepare(base);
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
      const spyClose = ctx.base.market.series[ctx.base.mi]!.c[si]!;
      const spy200 = ctx.spySma200[si]!;
      if (!Number.isNaN(spy200) && spyClose <= spy200) return "spy_below_sma200";
      return POPULAR_V1.signal(ctx, ti, si, own);
    }
  };
  testVariant("Variant E: SPY > SMA200 Regime Filter", spySma200);

  // 7. Combined: SPY > SMA200 + Climax Filter (surge <= 7.0x) + No premature exitSignal
  const combined = {
    ...POPULAR_V1,
    exitSignal: undefined,
    prepare(base: any) {
      const orig = POPULAR_V1.prepare(base);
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
      const spyClose = ctx.base.market.series[ctx.base.mi]!.c[si]!;
      const spy200 = ctx.spySma200[si]!;
      if (!Number.isNaN(spy200) && spyClose <= spy200) return "spy_below_sma200";
      const x = ctx.ind[ti]!;
      const normal = x.avgDollar[si - 1]!;
      if (!Number.isNaN(normal) && normal > 0) {
        const surge = x.dollar[si]! / normal;
        if (surge > 7.0) return "climax_exhaustion_surge";
      }
      return POPULAR_V1.signal(ctx, ti, si, own);
    }
  };
  testVariant("Variant F: Combined (SPY>SMA200 + Climax<=7x + No ExitSig)", combined);

  // 8. Combined + Breakout at 20-day high
  const combinedBreakout = {
    ...combined,
    signal(ctx: any, ti: number, si: number, own: any) {
      const s = ctx.base.market.series[ti]!;
      const c = s.c[si]!;
      let high20 = -Infinity;
      for (let k = Math.max(0, si - 20); k < si; k++) {
        if (s.c[k]! > high20) high20 = s.c[k]!;
      }
      if (c < high20) return "not_at_20d_high";
      return combined.signal(ctx, ti, si, own);
    }
  };
  testVariant("Variant G: Combined + 20d High Breakout", combinedBreakout);
}

main().catch(console.error);

```
