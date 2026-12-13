# Archived exploratory source: sports_candidate_experiments_v2.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `cb29e8c95cc77676a95500b7712fa732be4e95621291ee7381bc889b6fe284c8`

```typescript
import { readFileSync } from "fs";
import { runContinuousReplay } from "/dev-server/src/sports-research/continuous/replay";
import type { ContinuousConfig, Trade } from "/dev-server/src/sports-research/continuous/types";
import type { DailyBar } from "/dev-server/src/market-data/types";

const csv = readFileSync("/tmp/astr/daily_bars.csv", "utf-8");
const allBars: DailyBar[] = [];
for (const line of csv.split("\n")) {
  if (!line.trim()) continue;
  const [ticker, bar_date, open, high, low, close, volume] = line.split(",");
  if (!ticker || !bar_date) continue;
  allBars.push({ ticker, bar_date, open: Number(open), high: Number(high), low: Number(low), close: Number(close), volume: Number(volume) });
}

const rawCfg = JSON.parse(readFileSync("data/sports/continuous-v1.json", "utf-8"));

function evaluate(label: string, trades: Trade[]) {
  const resolved = trades.filter(t => t.exitDate !== null);
  if (!resolved.length) {
    console.log(`${label}: 0 trades`);
    return;
  }
  const wins = resolved.filter(t => t.netReturn > 0);
  const losses = resolved.filter(t => t.netReturn < 0);
  const wr = (wins.length / resolved.length) * 100;
  const gw = wins.reduce((s, t) => s + t.netReturn, 0);
  const gl = Math.abs(losses.reduce((s, t) => s + t.netReturn, 0));
  const pf = gl > 0 ? gw / gl : 999;
  const avgWin = wins.length ? (gw / wins.length) * 100 : 0;
  const avgLoss = losses.length ? (losses.reduce((s, t) => s + t.netReturn, 0) / losses.length) * 100 : 0;
  const netSum = resolved.reduce((s, t) => s + t.netReturn, 0) * 100;
  const extended = resolved.filter(t => t.extended).length;

  console.log(`${label.padEnd(58)}: Trades=${String(resolved.length).padStart(3)}, WinRate=${wr.toFixed(1).padStart(4)}%, PF=${pf.toFixed(3).padStart(5)}, NetSum=${netSum.toFixed(1).padStart(6)}%, AvgWin=${avgWin.toFixed(1).padStart(5)}%, AvgLoss=${avgLoss.toFixed(1).padStart(5)}%, Ext=${extended}`);
}

// Let's test setup params: compressionMax, breakoutMinRvol, pullbackMaxRsi
// In V1: compressionMax=4.5, breakoutMinRvol=1.5, pullbackMaxRsi=45, climaxRvol=2.0
// What if breakoutMinRvol = 1.2 or 1.8?
// What if compressionMax = 3.5?
const cfgTightComp: ContinuousConfig = {
  ...rawCfg,
  initialStopAtr: 3.0,
  trailStopAtr: 3.0,
  setupParams: { ...rawCfg.setupParams, compressionMax: 3.5 },
  catalystLinks: []
};
const resTightComp = runContinuousReplay(cfgTightComp, allBars);
evaluate("3.0x ATR + Tight Compression (Max 3.5)", resTightComp.trades.filter(t => t.exitDate && t.exitDate <= "2024-06-28"));

// What if pullback is made accessible: pullbackMaxRsi=55, climaxRvol=3.0?
const cfgPullback: ContinuousConfig = {
  ...rawCfg,
  initialStopAtr: 3.0,
  trailStopAtr: 3.0,
  setupParams: { ...rawCfg.setupParams, pullbackMaxRsi: 55, climaxRvol: 3.0 },
  catalystLinks: []
};
const resPullback = runContinuousReplay(cfgPullback, allBars);
evaluate("3.0x ATR + Relaxed Pullback (RSI<=55, Climax<=3.0)", resPullback.trades.filter(t => t.exitDate && t.exitDate <= "2024-06-28"));

// What if we test role universe weighting or filtering?
// As we saw, apparel lost -296.5% net sum because of the post-covid apparel collapse.
// What if we require stocks to be above their 50-day SMA or exclude chronic laggards?
console.log("Check setups triggered count in resPullback:");
const setupsCount: Record<string, number> = {};
for (const t of resPullback.trades) {
  setupsCount[t.setup] = (setupsCount[t.setup] || 0) + 1;
}
console.log(setupsCount);


```
