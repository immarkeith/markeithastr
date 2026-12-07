import type { DailyBar } from "../../market-data/types";

/** Per-session indicator values known at that session's close. Index i uses bars 0..i only. */
export interface IndicatorSeries {
  bars: DailyBar[];
  atr14: (number | null)[];
  atr20: (number | null)[];
  rsi14: (number | null)[];
  ema9: (number | null)[];
  ema20: (number | null)[];
  sma50: (number | null)[];
  rvol20: (number | null)[];
  ret50: (number | null)[];
}

function trueRange(bars: DailyBar[], i: number): number {
  const bar = bars[i]!;
  const prev = bars[i - 1];
  if (!prev) return bar.high - bar.low;
  return Math.max(bar.high - bar.low, Math.abs(bar.high - prev.close), Math.abs(bar.low - prev.close));
}

/** Wilder ATR: seeded with the simple mean of the first n true ranges (from bar 1), then ATR_t = ((n-1)ATR_{t-1} + TR_t)/n. */
export function wilderAtr(bars: DailyBar[], n: number): (number | null)[] {
  const out: (number | null)[] = bars.map(() => null);
  let atr: number | null = null;
  let seed = 0;
  for (let i = 1; i < bars.length; i++) {
    const tr = trueRange(bars, i);
    if (atr === null) {
      seed += tr;
      if (i === n) { atr = seed / n; out[i] = atr; }
    } else {
      atr = ((n - 1) * atr + tr) / n;
      out[i] = atr;
    }
  }
  return out;
}

export function wilderRsi(bars: DailyBar[], n = 14): (number | null)[] {
  const out: (number | null)[] = bars.map(() => null);
  let gain = 0, loss = 0;
  for (let i = 1; i < bars.length; i++) {
    const change = bars[i]!.close - bars[i - 1]!.close;
    const g = Math.max(0, change), l = Math.max(0, -change);
    if (i <= n) {
      gain += g; loss += l;
      if (i === n) { gain /= n; loss /= n; } else continue;
    } else {
      gain = ((n - 1) * gain + g) / n;
      loss = ((n - 1) * loss + l) / n;
    }
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

export function ema(values: number[], n: number): (number | null)[] {
  const out: (number | null)[] = values.map(() => null);
  const k = 2 / (n + 1);
  let current: number | null = null;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    if (current === null) {
      sum += v;
      if (i === n - 1) { current = sum / n; out[i] = current; }
    } else {
      current = v * k + current * (1 - k);
      out[i] = current;
    }
  }
  return out;
}

export function sma(values: number[], n: number): (number | null)[] {
  const out: (number | null)[] = values.map(() => null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i]!;
    if (i >= n) sum -= values[i - n]!;
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

/** Today's volume over the mean of the 20 sessions before it. */
export function relativeVolume(bars: DailyBar[], n = 20): (number | null)[] {
  return bars.map((bar, i) => {
    if (i < n) return null;
    let sum = 0;
    for (let k = i - n; k < i; k++) sum += bars[k]!.volume;
    return sum > 0 ? bar.volume / (sum / n) : null;
  });
}

export function computeIndicators(bars: DailyBar[]): IndicatorSeries {
  const closes = bars.map((bar) => bar.close);
  return {
    bars,
    atr14: wilderAtr(bars, 14), atr20: wilderAtr(bars, 20), rsi14: wilderRsi(bars, 14),
    ema9: ema(closes, 9), ema20: ema(closes, 20), sma50: sma(closes, 50), rvol20: relativeVolume(bars, 20),
    ret50: bars.map((bar, i) => (i >= 50 ? bar.close / bars[i - 50]!.close - 1 : null)),
  };
}
