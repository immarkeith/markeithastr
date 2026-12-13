# Archived exploratory source: sports_candidate_experiments.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `1ddb63ed1ea3bd03a648fdcdf1734a46b03d3c5702263fe2ff8f8c44e58c42f0`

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

console.log("================================================================================");
console.log("SPORTS RESEARCHER: CANDIDATE REFINEMENT EXPERIMENTS (DEVELOPMENT DATA)");
console.log("================================================================================");

// 1. V1 Baseline on full data, filtered to Dev
const cfgFull: ContinuousConfig = { ...rawCfg, catalystLinks: [] };
const resFull = runContinuousReplay(cfgFull, allBars);
const v1DevTrades = resFull.trades.filter(t => t.exitDate && t.exitDate <= "2024-06-28");
evaluate("V1 Baseline (Dev Period: 2.0x ATR Stop)", v1DevTrades);

// 2. Candidate 1: 2.5x ATR Stop
const cfg25: ContinuousConfig = { ...rawCfg, initialStopAtr: 2.5, trailStopAtr: 2.5, catalystLinks: [] };
const res25 = runContinuousReplay(cfg25, allBars);
const c1Dev = res25.trades.filter(t => t.exitDate && t.exitDate <= "2024-06-28");
evaluate("Candidate 1: 2.5x ATR Stop", c1Dev);

// 3. Candidate 2: 3.0x ATR Stop
const cfg30: ContinuousConfig = { ...rawCfg, initialStopAtr: 3.0, trailStopAtr: 3.0, catalystLinks: [] };
const res30 = runContinuousReplay(cfg30, allBars);
const c2Dev = res30.trades.filter(t => t.exitDate && t.exitDate <= "2024-06-28");
evaluate("Candidate 2: 3.0x ATR Stop", c2Dev);

// 4. Candidate 3: 3.0x ATR Stop + Higher Grade Threshold (e.g. minGrade 85)
const cfg30Grade85: ContinuousConfig = { ...rawCfg, initialStopAtr: 3.0, trailStopAtr: 3.0, minGrade: 85, catalystLinks: [] };
const res30Grade85 = runContinuousReplay(cfg30Grade85, allBars);
const c3Dev = res30Grade85.trades.filter(t => t.exitDate && t.exitDate <= "2024-06-28");
evaluate("Candidate 3: 3.0x ATR Stop + Min Grade 85", c3Dev);

// 5. Candidate 4: 3.0x ATR Stop + Min Grade 90
const cfg30Grade90: ContinuousConfig = { ...rawCfg, initialStopAtr: 3.0, trailStopAtr: 3.0, minGrade: 90, catalystLinks: [] };
const res30Grade90 = runContinuousReplay(cfg30Grade90, allBars);
const c4Dev = res30Grade90.trades.filter(t => t.exitDate && t.exitDate <= "2024-06-28");
evaluate("Candidate 4: 3.0x ATR Stop + Min Grade 90", c4Dev);


```
