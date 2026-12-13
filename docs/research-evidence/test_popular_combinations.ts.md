# Archived exploratory source: test_popular_combinations.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `c7bc70bdf4c5f02e20f3ee1fe5c757e4fd062b0ae65dd7743305520939d4042f`

```typescript
import { loadMarketCsv } from "/dev-server/src/researchers/market";
import { runSwingReplay } from "/dev-server/src/researchers/engine";
import { POPULAR_V1 } from "/dev-server/src/researchers/popular/popular";

async function main() {
  const market = await loadMarketCsv("/tmp/astr/daily_bars.csv", "SPY", "2024-06-28");

  function test(label: string, rules: any) {
    const res = runSwingReplay(market, rules);
    const m = res.metrics;
    console.log(`${label.padEnd(55)}: Closed=${m.closed_trades}, WinRate=${Number(m.win_rate_pct).toFixed(1)}%, PF=${Number(m.profit_factor).toFixed(3)}, NetRet=${Number(m.total_return_net_pct).toFixed(2)}%, AvgWin=${Number(m.average_win_pct).toFixed(1)}%, AvgLoss=${Number(m.average_loss_pct).toFixed(1)}%, MaxDD=${Number(m.max_drawdown_pct).toFixed(1)}%, Ext=${m.extended_trades}`);
  }

  // Baseline
  test("V1 Baseline", POPULAR_V1);

  // Comb 1: Prior 5d <= 8% + 2.5x ATR stop
  test("Comb 1: Prior 5d <= 8% + 2.5x ATR", {
    ...POPULAR_V1,
    initialStopAtr: 2.5,
    signal(ctx: any, ti: number, si: number, own: any) {
      const s = ctx.base.market.series[ti]!;
      const c = s.c[si]!, p5 = s.c[si - 5]!;
      if (!Number.isNaN(p5) && c / p5 - 1 > 0.08) return "exhausted_hype";
      return POPULAR_V1.signal(ctx, ti, si, own);
    }
  });

  // Comb 2: Prior 5d <= 8% + 2.5x ATR + SPY > SMA200
  test("Comb 2: Prior 5d <= 8% + 2.5x ATR + SPY>SMA200", {
    ...POPULAR_V1,
    initialStopAtr: 2.5,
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
      const s = ctx.base.market.series[ti]!;
      const c = s.c[si]!, p5 = s.c[si - 5]!;
      if (!Number.isNaN(p5) && c / p5 - 1 > 0.08) return "exhausted_hype";
      return POPULAR_V1.signal(ctx, ti, si, own);
    }
  });

  // Comb 3: Comb 2 + Climax Surge Filter (surge <= 7.0x)
  test("Comb 3: Comb 2 + Surge <= 7.0x", {
    ...POPULAR_V1,
    initialStopAtr: 2.5,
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
  });

  // Comb 4: Comb 3 + Price-based exit only (no exitSignal)
  test("Comb 4: Comb 3 + No premature exitSignal", {
    ...POPULAR_V1,
    initialStopAtr: 2.5,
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
  });
}

main().catch(console.error);

```
