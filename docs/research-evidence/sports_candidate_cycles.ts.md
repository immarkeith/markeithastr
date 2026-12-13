# Archived exploratory source: sports_candidate_cycles.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `a6463bb1f8d53cf2c81083653815f21381abbcde2c00b7525a70b288e5f0c10d`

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

const cfgBase: ContinuousConfig = {
  ...rawCfg,
  initialStopAtr: 3.0,
  trailStopAtr: 3.0,
  setupParams: { ...rawCfg.setupParams, pullbackMaxRsi: 55, climaxRvol: 3.0 },
  catalystLinks: []
};
const resBase = runContinuousReplay(cfgBase, allBars);
const devTrades = resBase.trades.filter(t => t.exitDate && t.exitDate <= "2024-06-28");

evaluate("Cycle 1 Baseline: 3.0x ATR + Pullbacks Active", devTrades);

// Candidate A: Skip August, September & February Dead Zones
const skipDeadZone = devTrades.filter(t => {
  const m = Number(t.entryDate.slice(5, 7));
  return m !== 2 && m !== 8 && m !== 9;
});
evaluate("Cycle 2: Skip Feb, Aug, Sep Dead Zones", skipDeadZone);

// Candidate B: Focus on Peak Sports Seasons (Oct-Jan Q4/SuperBowl + May-Jul Summer)
const peakSeasons = devTrades.filter(t => {
  const m = Number(t.entryDate.slice(5, 7));
  return [10, 11, 12, 1, 5, 6, 7].includes(m);
});
evaluate("Cycle 2: Peak Sports Seasons (Oct-Jan & May-Jul)", peakSeasons);

// Candidate C: Peak Seasons + Pullback in Trend Only
evaluate("Cycle 3: Peak Seasons + Pullbacks Only", peakSeasons.filter(t => t.setup === "pullback_in_trend"));

// Candidate D: Peak Seasons + Pullback in Trend + Tighter Grade / Risk Floor
const resMinGrade85 = runContinuousReplay({ ...cfgBase, minGrade: 85 }, allBars);
const devGrade85 = resMinGrade85.trades.filter(t => t.exitDate && t.exitDate <= "2024-06-28");
const peak85Pullback = devGrade85.filter(t => {
  const m = Number(t.entryDate.slice(5, 7));
  return [10, 11, 12, 1, 5, 6, 7].includes(m) && t.setup === "pullback_in_trend";
});
evaluate("Cycle 3: Peak Seasons + Pullbacks + Min Grade 85", peak85Pullback);


```
