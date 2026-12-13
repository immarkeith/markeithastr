# Archived exploratory source: test_popular_refinement.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `cf2f6b2c82958ad914259f8175629cb67e881d84f5fe3fabeaa0845f260d49a4`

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

  // Candidate 1: Remove fading attention exitSignal (pure trailing ATR stop + checkpoint)
  test("Candidate 1: Price-based Exit Only (No Fading Exit)", {
    ...POPULAR_V1,
    exitSignal: undefined,
  });

  // Candidate 2: Exhaustion Filter (prior 5d return <= 8%)
  test("Candidate 2: Exhaustion Filter (Prior 5d Ret <= 8%)", {
    ...POPULAR_V1,
    signal(ctx: any, ti: number, si: number, own: any) {
      const s = ctx.base.market.series[ti]!;
      const c = s.c[si]!, p5 = s.c[si - 5]!;
      if (!Number.isNaN(p5) && c / p5 - 1 > 0.08) return "exhausted_hype_run";
      return POPULAR_V1.signal(ctx, ti, si, own);
    }
  });

  // Candidate 3: Emerging Base (Prior 5d Ret <= 5% + Surge <= 6x)
  test("Candidate 3: Emerging Base (5d <= 5% + Surge <= 6x)", {
    ...POPULAR_V1,
    signal(ctx: any, ti: number, si: number, own: any) {
      const s = ctx.base.market.series[ti]!, x = ctx.ind[ti]!;
      const c = s.c[si]!, p5 = s.c[si - 5]!;
      const normal = x.avgDollar[si - 1]!;
      if (!Number.isNaN(normal) && normal > 0) {
        const surge = x.dollar[si]! / normal;
        if (surge > 6.0) return "climax_surge";
      }
      if (!Number.isNaN(p5) && c / p5 - 1 > 0.05) return "exhausted_run";
      return POPULAR_V1.signal(ctx, ti, si, own);
    }
  });

  // Candidate 4: Price-based Exit + Emerging Base (5d <= 5% + Surge <= 6x)
  test("Candidate 4: Price-based Exit + Emerging Base", {
    ...POPULAR_V1,
    exitSignal: undefined,
    signal(ctx: any, ti: number, si: number, own: any) {
      const s = ctx.base.market.series[ti]!, x = ctx.ind[ti]!;
      const c = s.c[si]!, p5 = s.c[si - 5]!;
      const normal = x.avgDollar[si - 1]!;
      if (!Number.isNaN(normal) && normal > 0) {
        const surge = x.dollar[si]! / normal;
        if (surge > 6.0) return "climax_surge";
      }
      if (!Number.isNaN(p5) && c / p5 - 1 > 0.05) return "exhausted_run";
      return POPULAR_V1.signal(ctx, ti, si, own);
    }
  });

  // Candidate 5: Candidate 4 + SPY > SMA200 Gate
  test("Candidate 5: Candidate 4 + SPY > SMA200 Macro Gate", {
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
      const s = ctx.base.market.series[ti]!, x = ctx.ind[ti]!;
      const c = s.c[si]!, p5 = s.c[si - 5]!;
      const normal = x.avgDollar[si - 1]!;
      if (!Number.isNaN(normal) && normal > 0) {
        const surge = x.dollar[si]! / normal;
        if (surge > 6.0) return "climax_surge";
      }
      if (!Number.isNaN(p5) && c / p5 - 1 > 0.05) return "exhausted_run";
      return POPULAR_V1.signal(ctx, ti, si, own);
    }
  });

  // Candidate 6: Candidate 5 + Wider Initial Stop (2.5x ATR instead of 2.0x ATR)
  test("Candidate 6: Candidate 5 + 2.5x ATR Stop", {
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
        if (surge > 6.0) return "climax_surge";
      }
      if (!Number.isNaN(p5) && c / p5 - 1 > 0.05) return "exhausted_run";
      return POPULAR_V1.signal(ctx, ti, si, own);
    }
  });
}

main().catch(console.error);

```
