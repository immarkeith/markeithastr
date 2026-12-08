import type { DailyBar } from "../../market-data/types";

/** Full empirical spectrum: tactical, intermediate/seasonal and structural; no role receives a fixed horizon. */
export const HORIZON_GRID = [2, 3, 5, 10, 20, 40, 60, 120, 252] as const;

export function netReturn(entryOpen: number, exitPrice: number, slippage: number): number {
  return (exitPrice * (1 - slippage)) / (entryOpen * (1 + slippage)) - 1;
}

/**
 * Fixed-horizon outcome used for horizon discovery: open entry at index e, initial stop, exit at open e+h.
 * Gap below the stop fills at the actual open; an intraday touch fills at the stop.
 * Returns null when the bars to complete it do not exist yet (never fabricated).
 */
export function fixedHorizonOutcome(bars: DailyBar[], e: number, h: number, stop: number, slippage: number): { net: number; maturityIndex: number; exit: string } | null {
  const entry = bars[e];
  if (!entry) return null;
  for (let k = e; k < e + h; k++) {
    const bar = bars[k];
    if (!bar) return null;
    if (k > e && bar.open <= stop) return { net: netReturn(entry.open, bar.open, slippage), maturityIndex: k, exit: "gap_stop" };
    if (bar.low <= stop) return { net: netReturn(entry.open, Math.min(stop, bar.open), slippage), maturityIndex: k, exit: "stop_touch" };
  }
  const exitBar = bars[e + h];
  if (!exitBar) return null;
  return { net: netReturn(entry.open, exitBar.open, slippage), maturityIndex: e + h, exit: "horizon_open" };
}

/** TrailStop_t = max(TrailStop_{t-1}, max_{j∈[activation,t]} H_j − m·ATR14_t); it never decreases. */
export function ratchetTrailStop(previous: number | null, highestSinceActivation: number, atr14: number, multiple = 2): number {
  const candidate = highestSinceActivation - multiple * atr14;
  return previous === null ? candidate : Math.max(previous, candidate);
}
