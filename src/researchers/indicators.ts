import type { Market, Series } from "./market";
import { suspectedSplit } from "./short-term/spike";

/** Causal helpers shared by the researchers: index i reads sessions <= i, and any absent bar in a window leaves NaN. */
export const clip = (v: number) => Math.min(100, Math.max(0, v));
const blank = (n: number) => new Float64Array(n).fill(NaN);

export function rollMean(x: Float64Array, len: number): Float64Array {
  const out = blank(x.length);
  for (let i = len - 1; i < x.length; i++) {
    let sum = 0;
    for (let k = i - len + 1; k <= i; k++) sum += x[k]!;
    out[i] = sum / len;
  }
  return out;
}
export function rollMax(x: Float64Array, len: number): Float64Array {
  const out = blank(x.length);
  for (let i = len - 1; i < x.length; i++) {
    let hi = -Infinity;
    for (let k = i - len + 1; k <= i; k++) { const v = x[k]!; if (Number.isNaN(v)) { hi = NaN; break; } if (v > hi) hi = v; }
    out[i] = hi;
  }
  return out;
}
export function rollMin(x: Float64Array, len: number): Float64Array {
  const neg = x.map((v) => -v);
  return rollMax(neg, len).map((v) => -v);
}
/** Largest peak-to-trough fall of the close inside the trailing window, as a fraction. */
export function rollDrawdown(c: Float64Array, len: number): Float64Array {
  const out = blank(c.length);
  for (let i = len - 1; i < c.length; i++) {
    let peak = -Infinity, dd = 0;
    for (let k = i - len + 1; k <= i; k++) { const v = c[k]!; if (Number.isNaN(v)) { dd = NaN; break; } if (v > peak) peak = v; dd = Math.max(dd, 1 - v / peak); }
    out[i] = dd;
  }
  return out;
}
export function ret(c: Float64Array, n: number): Float64Array {
  const out = blank(c.length);
  for (let i = n; i < c.length; i++) out[i] = c[i]! / c[i - n]! - 1;
  return out;
}
/** Simple 14-session average of true range. */
export function atr14(s: Series): Float64Array {
  const tr = blank(s.c.length);
  for (let i = 1; i < tr.length; i++) { const pc = s.c[i - 1]!, h = s.h[i]!, l = s.l[i]!; tr[i] = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)); }
  return rollMean(tr, 14);
}
/** 1 where an overnight move on a common split factor happened within the trailing lookback. */
export function splitNear(s: Series, lookback: number): Uint8Array {
  const n = s.c.length, split = new Uint8Array(n), near = new Uint8Array(n);
  for (let i = 1; i < n; i++) if (suspectedSplit(s.c[i - 1]!, s.o[i]!)) split[i] = 1;
  for (let i = 0; i < n; i++) for (let k = Math.max(1, i - lookback + 1); k <= i; k++) if (split[k]) { near[i] = 1; break; }
  return near;
}
/** Position of the close inside the session's own range, 0-1. */
export const rangePosition = (s: Series, i: number) => Math.min(1, Math.max(0, (s.c[i]! - s.l[i]!) / Math.max(s.h[i]! - s.l[i]!, 1e-4)));
export function perTicker<T>(market: Market, active: boolean[], build: (s: Series) => T): Array<T | null> {
  return market.series.map((s, i) => (active[i] ? build(s) : null));
}
/** 14-session relative strength from simple averages of the last 14 close-to-close changes; any absent bar in the window leaves NaN. */
export function rsi14(c: Float64Array): Float64Array {
  const out = blank(c.length);
  for (let i = 14; i < c.length; i++) {
    let gain = 0, loss = 0;
    for (let k = i - 13; k <= i; k++) { const d = c[k]! - c[k - 1]!; if (d > 0) gain += d; else loss -= d; }
    if (Number.isNaN(gain) || Number.isNaN(loss)) continue;
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}
/** True when the market closed above its own average, false when not, null when either input is absent (an unconfirmed gate never opens). */
export function marketAbove(marketClose: Float64Array, average: Float64Array, si: number): boolean | null {
  const c = marketClose[si]!, a = average[si]!;
  return Number.isNaN(c) || Number.isNaN(a) ? null : c > a;
}
