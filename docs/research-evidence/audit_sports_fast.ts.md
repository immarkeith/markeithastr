# Archived exploratory source: audit_sports_fast.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. These audit scripts replay the saved V1 rule sets on the full history, including the period from July 2024, so their sweeps are not fresh validation.

SHA-256: `ed8790b753a1e89aefec9d4ad0d8926b7e2f75c8cba56f7e25975bc88dfffd3c`

```typescript
import { readFileSync } from "fs";
import { createReadStream } from "fs";
import { createInterface } from "readline";
import { runContinuousReplay } from "/dev-server/src/sports-research/continuous/replay";
import type { ContinuousConfig, Trade } from "/dev-server/src/sports-research/continuous/types";
import type { DailyBar } from "/dev-server/src/market-data/types";

const rawCfg: ContinuousConfig = JSON.parse(readFileSync("data/sports/continuous-v1.json", "utf-8"));
const sportsTickers = new Set(rawCfg.universe.map(u => u.ticker));
sportsTickers.add("SPY");

async function loadSportsBars(): Promise<DailyBar[]> {
  const bars: DailyBar[] = [];
  const lines = createInterface({ input: createReadStream("/tmp/astr/daily_bars.csv"), crlfDelay: Infinity });
  for await (const line of lines) {
    if (!line) continue;
    const p = line.split(",");
    if (sportsTickers.has(p[0]!)) {
      bars.push({
        ticker: p[0]!,
        bar_date: p[1]!,
        open: Number(p[2]),
        high: Number(p[3]),
        low: Number(p[4]),
        close: Number(p[5]),
        volume: Number(p[6])
      });
    }
  }
  return bars;
}

async function run() {
  const allBars = await loadSportsBars();
  console.log(`Loaded ${allBars.length} bars for ${sportsTickers.size} sports tickers`);

  function summarize(label: string, trades: Trade[]) {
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
    const avgNet = (resolved.reduce((s, t) => s + t.netReturn, 0) / resolved.length) * 100;
    const avgHold = resolved.reduce((s, t) => s + t.barsHeld, 0) / resolved.length;
    console.log(`${label.padEnd(42)}: Trades=${String(resolved.length).padStart(4)}, WinRate=${wr.toFixed(1).padStart(5)}%, PF=${pf.toFixed(3).padStart(5)}, AvgNet=${avgNet.toFixed(2).padStart(6)}%, AvgHold=${avgHold.toFixed(1).padStart(4)}`);
  }

  console.log("\n--- SPORTS RESEARCHER: HOLDING PERIOD SWEEP ---");
  for (const hold of [5, 10, 15, 20, 30]) {
    const cfg: ContinuousConfig = { ...rawCfg, horizonDays: hold };
    const res = runContinuousReplay(cfg, allBars);
    summarize(`Holding Checkpoint: ${hold} sessions`, res.trades);
  }

  console.log("\n--- SPORTS RESEARCHER: ENTRY SCORE THRESHOLD SWEEP ---");
  for (const thresh of [50, 55, 60, 65, 70]) {
    const cfg: ContinuousConfig = { ...rawCfg, entryThreshold: thresh };
    const res = runContinuousReplay(cfg, allBars);
    summarize(`Entry Threshold: Score >= ${thresh}`, res.trades);
  }

  console.log("\n--- SPORTS RESEARCHER: ATR STOP SENSITIVITY ---");
  for (const stopAtr of [1.5, 2.0, 2.5, 3.0, 3.5]) {
    const cfg: ContinuousConfig = { ...rawCfg, initialStopAtr: stopAtr, trailStopAtr: stopAtr };
    const res = runContinuousReplay(cfg, allBars);
    summarize(`Stop ATR Multiple: ${stopAtr}x`, res.trades);
  }
}

run().catch(console.error);

```
