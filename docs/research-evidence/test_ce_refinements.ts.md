# Archived exploratory source: test_ce_refinements.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `3b43120eafe0ab6abe6c81a75a542d1f48e541059253941da8fe9d00e4682ac8`

```typescript
import { loadMarketCsv } from "/dev-server/src/researchers/market";
import { runSwingReplay } from "/dev-server/src/researchers/engine";
import { CE_V1 } from "/dev-server/src/researchers/consumer-entertainment/ce";

async function main() {
  const market = await loadMarketCsv("/tmp/astr/daily_bars.csv", "SPY", "2024-06-28");

  function test(label: string, rules: any) {
    const res = runSwingReplay(market, rules);
    const m = res.metrics;
    console.log(`${label.padEnd(55)}: Closed=${m.closed_trades}, WinRate=${Number(m.win_rate_pct).toFixed(1)}%, PF=${Number(m.profit_factor).toFixed(3)}, NetRet=${Number(m.total_return_net_pct).toFixed(2)}%, AvgWin=${Number(m.average_win_pct).toFixed(1)}%, AvgLoss=${Number(m.average_loss_pct).toFixed(1)}%, MaxDD=${Number(m.max_drawdown_pct).toFixed(1)}%, Ext=${m.extended_trades}`);
  }

  // Baseline
  test("V1 Baseline", CE_V1);

  // 1. Seasonal Slump Filter: No entries in August & September
  test("Candidate 1: Skip Aug & Sep Slump", {
    ...CE_V1,
    signal(ctx: any, ti: number, si: number, own: any) {
      const date = ctx.base.market.sessions[si]!;
      const month = Number(date.slice(5, 7));
      if (month === 8 || month === 9) return "seasonal_late_summer_slump";
      return CE_V1.signal(ctx, ti, si, own);
    }
  });

  // 2. Macro Gate: SPY > SMA200
  test("Candidate 2: SPY > SMA200 Macro Gate", {
    ...CE_V1,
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
      const spyClose = ctx.base.market.series[ctx.base.mi]!.c[si]!;
      const spy200 = ctx.spySma200[si]!;
      if (!Number.isNaN(spy200) && spyClose <= spy200) return "spy_below_sma200";
      return CE_V1.signal(ctx, ti, si, own);
    }
  });

  // 3. Skip Aug/Sep + SPY > SMA200
  test("Candidate 3: Skip Aug/Sep + SPY > SMA200", {
    ...CE_V1,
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
  });

  // 4. Candidate 3 + 12-session Checkpoint (~2.5 weeks)
  test("Candidate 4: Cand 3 + 12-session Checkpoint", {
    ...CE_V1,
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
  });

  // 5. Candidate 4 + 2.5x ATR Stop
  test("Candidate 5: Cand 4 + 2.5x ATR Stop", {
    ...CE_V1,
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
  });

  // 6. Pre-Holiday Accumulation Boost (Oct-Nov focus) + Summer Focus (May-Jul)
  test("Candidate 6: Seasonal Cycle Focus (Oct-Jan & May-Jul only)", {
    ...CE_V1,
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
      // Focus on known high-probability seasonal windows: May-Jul and Oct-Jan
      const isPeakSeason = (month >= 5 && month <= 7) || month >= 10 || month === 1;
      if (!isPeakSeason) return "off_season_window";
      const spyClose = ctx.base.market.series[ctx.base.mi]!.c[si]!;
      const spy200 = ctx.spySma200[si]!;
      if (!Number.isNaN(spy200) && spyClose <= spy200) return "spy_below_sma200";
      return CE_V1.signal(ctx, ti, si, own);
    }
  });
}

main().catch(console.error);

```
