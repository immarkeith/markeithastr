# Archived exploratory source: run_full_investigation.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. These audit scripts replay the saved V1 rule sets on the full history, including the period from July 2024, so their sweeps are not fresh validation.

SHA-256: `ed22a1d40791856226863e10563c5f99ab70148d0067c6f4a5cedf0e28ad4b51`

```typescript
import { loadMarketCsv } from "/dev-server/src/researchers/market";
import { RESEARCHERS } from "/dev-server/src/researchers/registry";
import { SPIKE_V1, runSpikeReplay, spikeScore } from "/dev-server/src/researchers/short-term/spike";
import { LONG_TERM_V1, LONG_TERM_CHECKPOINT } from "/dev-server/src/researchers/long-term/long-term";
import { POPULAR_V1, POPULAR_CHECKPOINT } from "/dev-server/src/researchers/popular/popular";
import { runSwingReplay } from "/dev-server/src/researchers/engine";
import { rollMean } from "/dev-server/src/researchers/indicators";

async function run() {
  console.log("Loading market data...");
  const market = await loadMarketCsv("/tmp/astr/daily_bars.csv", "SPY", "2026-12-08");
  console.log(`Loaded ${market.tickers.length} tickers, ${market.sessions.length} sessions`);

  // =========================================================
  // 3. HOLDING-PERIOD VERIFICATION
  // =========================================================
  console.log("\n=======================================================");
  console.log("3. HOLDING-PERIOD VERIFICATION (EXACT ENGINE TESTS)");
  console.log("=======================================================");

  // Spike: 3 days vs 5 days
  const spike3 = runSpikeReplay(market, { ...SPIKE_V1, checkpointCalendarDays: 3 });
  const spike5 = runSpikeReplay(market, { ...SPIKE_V1, checkpointCalendarDays: 5 });
  console.log("SPIKE (3 CALENDAR DAYS):", {
    trades: spike3.trades.length,
    pf: spike3.metrics.profit_factor,
    winRate: spike3.metrics.win_rate_pct,
    totalRetNet: spike3.metrics.total_return_net_pct,
    maxDd: spike3.metrics.max_drawdown_pct,
    avgHold: spike3.metrics.average_actual_sessions,
    extended: spike3.metrics.extended_trades
  });
  console.log("SPIKE (5 CALENDAR DAYS):", {
    trades: spike5.trades.length,
    pf: spike5.metrics.profit_factor,
    winRate: spike5.metrics.win_rate_pct,
    totalRetNet: spike5.metrics.total_return_net_pct,
    maxDd: spike5.metrics.max_drawdown_pct,
    avgHold: spike5.metrics.average_actual_sessions,
    extended: spike5.metrics.extended_trades
  });

  // Long-Term: 3 months vs 6 months
  const lt3Rules = {
    ...LONG_TERM_V1,
    checkpoint: () => ({ calendarMonths: 3 })
  };
  const lt6Rules = {
    ...LONG_TERM_V1,
    checkpoint: () => ({ calendarMonths: 6 })
  };
  const lt3 = runSwingReplay(market, lt3Rules);
  const lt6 = runSwingReplay(market, lt6Rules);
  console.log("LONG-TERM (3 MONTHS):", {
    trades: lt3.trades.length,
    pf: lt3.metrics.profit_factor,
    winRate: lt3.metrics.win_rate_pct,
    totalRetNet: lt3.metrics.total_return_net_pct,
    maxDd: lt3.metrics.max_drawdown_pct,
    avgHold: lt3.metrics.average_actual_sessions,
    extended: lt3.metrics.extended_trades
  });
  console.log("LONG-TERM (6 MONTHS):", {
    trades: lt6.trades.length,
    pf: lt6.metrics.profit_factor,
    winRate: lt6.metrics.win_rate_pct,
    totalRetNet: lt6.metrics.total_return_net_pct,
    maxDd: lt6.metrics.max_drawdown_pct,
    avgHold: lt6.metrics.average_actual_sessions,
    extended: lt6.metrics.extended_trades
  });

  // Popular: 3 weeks vs 4 weeks
  const pop3Rules = {
    ...POPULAR_V1,
    checkpoint: () => ({ calendarDays: 21 })
  };
  const pop4Rules = {
    ...POPULAR_V1,
    checkpoint: () => ({ calendarDays: 28 })
  };
  const pop3 = runSwingReplay(market, pop3Rules);
  const pop4 = runSwingReplay(market, pop4Rules);
  console.log("POPULAR (3 WEEKS / 21 CALENDAR DAYS):", {
    trades: pop3.trades.length,
    pf: pop3.metrics.profit_factor,
    winRate: pop3.metrics.win_rate_pct,
    totalRetNet: pop3.metrics.total_return_net_pct,
    maxDd: pop3.metrics.max_drawdown_pct,
    avgHold: pop3.metrics.average_actual_sessions,
    extended: pop3.metrics.extended_trades
  });
  console.log("POPULAR (4 WEEKS / 28 CALENDAR DAYS):", {
    trades: pop4.trades.length,
    pf: pop4.metrics.profit_factor,
    winRate: pop4.metrics.win_rate_pct,
    totalRetNet: pop4.metrics.total_return_net_pct,
    maxDd: pop4.metrics.max_drawdown_pct,
    avgHold: pop4.metrics.average_actual_sessions,
    extended: pop4.metrics.extended_trades
  });

  // =========================================================
  // 2. VARIABLE WEIGHT OPTIMIZATION (SPIKE EXAMPLE)
  // =========================================================
  console.log("\n=======================================================");
  console.log("2. VARIABLE WEIGHT OPTIMIZATION (SPIKE SUITE)");
  console.log("=======================================================");
  const spikeWeightConfigs = [
    { label: "Original (0.30M, 0.25V, 0.20H, 0.15B, 0.10R)", weights: { M: 0.30, V: 0.25, H: 0.20, B: 0.15, R: 0.10 } },
    { label: "Equal Weights (0.20 all)", weights: { M: 0.20, V: 0.20, H: 0.20, B: 0.20, R: 0.20 } },
    { label: "Momentum Heavy (0.45M, 0.15V, 0.15H, 0.15B, 0.10R)", weights: { M: 0.45, V: 0.15, H: 0.15, B: 0.15, R: 0.10 } },
    { label: "Volume Heavy (0.20M, 0.40V, 0.15H, 0.15B, 0.10R)", weights: { M: 0.20, V: 0.40, H: 0.15, B: 0.15, R: 0.10 } },
    { label: "History Heavy (0.20M, 0.20V, 0.35H, 0.15B, 0.10R)", weights: { M: 0.20, V: 0.20, H: 0.35, B: 0.15, R: 0.10 } },
  ];
  for (const wc of spikeWeightConfigs) {
    const res = runSpikeReplay(market, { ...SPIKE_V1, weights: wc.weights });
    console.log(`Weight: ${wc.label} -> Trades: ${res.trades.length}, PF: ${res.metrics.profit_factor}, WinRate: ${res.metrics.win_rate_pct}%, NetRet: ${res.metrics.total_return_net_pct}%, MaxDD: ${res.metrics.max_drawdown_pct}%`);
  }

  // =========================================================
  // 6. SENSITIVITY VERIFICATION (SPIKE PARAMETER PERTURBATIONS)
  // =========================================================
  console.log("\n=======================================================");
  console.log("6. SENSITIVITY VERIFICATION (SPIKE PARAMETERS)");
  console.log("=======================================================");
  const sensitivityTests = [
    { param: "Baseline (Score >= 68, Stop 2.0 ATR, Ext 1.2 ATR)", cfg: SPIKE_V1 },
    { param: "Score Threshold -10% (61)", cfg: { ...SPIKE_V1, scoreThreshold: 61 } },
    { param: "Score Threshold +10% (75)", cfg: { ...SPIKE_V1, scoreThreshold: 75 } },
    { param: "Initial Stop -15% (1.7 ATR)", cfg: { ...SPIKE_V1, initialStopAtr: 1.7 } },
    { param: "Initial Stop +15% (2.3 ATR)", cfg: { ...SPIKE_V1, initialStopAtr: 2.3 } },
    { param: "Extension Stop -15% (1.0 ATR)", cfg: { ...SPIKE_V1, extensionStopAtr: 1.0 } },
    { param: "Extension Stop +15% (1.4 ATR)", cfg: { ...SPIKE_V1, extensionStopAtr: 1.4 } },
  ];
  for (const st of sensitivityTests) {
    const res = runSpikeReplay(market, st.cfg);
    console.log(`${st.param.padEnd(45)} -> Trades: ${res.trades.length.toString().padStart(5)}, PF: ${res.metrics.profit_factor.toString().padStart(6)}, WinRate: ${res.metrics.win_rate_pct.toString().padStart(5)}%, NetRet: ${res.metrics.total_return_net_pct.toString().padStart(7)}%, MaxDD: ${res.metrics.max_drawdown_pct.toString().padStart(6)}%`);
  }
}

run().catch(console.error);

```
