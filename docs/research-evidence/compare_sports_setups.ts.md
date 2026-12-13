# Archived exploratory source: compare_sports_setups.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `841891f96ca8aecf3a579bf46cbef4b35255144cc833fe1a31c41fda6c0871f5`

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

  console.log(`${label.padEnd(55)}: Trades=${String(resolved.length).padStart(3)}, WinRate=${wr.toFixed(1).padStart(4)}%, PF=${pf.toFixed(3).padStart(5)}, NetSum=${netSum.toFixed(1).padStart(6)}%, AvgWin=${avgWin.toFixed(1).padStart(5)}%, AvgLoss=${avgLoss.toFixed(1).padStart(5)}%, Ext=${extended}`);
}

const cfgPullback: ContinuousConfig = {
  ...rawCfg,
  initialStopAtr: 3.0,
  trailStopAtr: 3.0,
  setupParams: { ...rawCfg.setupParams, pullbackMaxRsi: 55, climaxRvol: 3.0 },
  catalystLinks: []
};
const resPullback = runContinuousReplay(cfgPullback, allBars);
const devTrades = resPullback.trades.filter(t => t.exitDate && t.exitDate <= "2024-06-28");

evaluate("Dev: All Setups", devTrades);
evaluate("Dev: Pullback in Trend Only", devTrades.filter(t => t.setup === "pullback_in_trend"));
evaluate("Dev: Volatility Breakout Only", devTrades.filter(t => t.setup === "volatility_breakout"));


```
