# Archived exploratory source: export_pullbacks.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `84de5e4f6af6d5ae9df9e78cd4a56d08107ef338b2947cb384cc09df43e28c89`

```typescript
import { readFileSync, writeFileSync } from "fs";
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
const cfgPullback: ContinuousConfig = {
  ...rawCfg,
  initialStopAtr: 3.0,
  trailStopAtr: 3.0,
  setupParams: { ...rawCfg.setupParams, pullbackMaxRsi: 55, climaxRvol: 3.0 },
  catalystLinks: []
};
const resPullback = runContinuousReplay(cfgPullback, allBars);
writeFileSync("/tmp/astr/sports_candidate_trades.json", JSON.stringify(resPullback.trades.map(t => ({
  ticker: t.ticker,
  setup: t.setup,
  role: t.role,
  entryDate: t.entryDate,
  exitDate: t.exitDate,
  netReturn: t.netReturn,
  exitReason: t.exitReason,
  extended: t.extended,
  scheduledHorizon: t.scheduledHorizon,
  actualSessions: t.actualSessions
}))));
console.log("Exported candidate trades:", resPullback.trades.length);

```
