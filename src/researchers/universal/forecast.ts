import type { Market } from "../market";
import { suspectedSplit } from "../short-term/spike";
import { UNIVERSAL_RULES, type UniversalRules } from "./rules";
import { evidenceFor, likelyRange, type Evidence, type Range } from "./evidence";

/**
 * An explicit forecast a formula states at the close of `date`: the stock's close will have moved at least `move` in
 * `direction` at some close within the next `sessions`. It exists whether or not the stock was bought.
 */
export interface Forecast { ticker: string; date: string; direction: "up" | "down"; move: number; sessions: number }
export interface ForecastAccuracy {
  stated: number; scored: number; correct: number;
  /** Share of scored forecasts whose stated target was reached. This, and nothing else, is predictive accuracy. */
  rate: number | null; range: Range | null; evidence: Evidence;
  /** Move actually seen at the end of the window, in the forecast direction, averaged over scored forecasts. */
  averageRealisedMove: number | null;
  /** Window not finished yet, and forecasts that cannot be checked (no bar at the start, or a jump that looks like a stock split). */
  pending: number; unverifiable: number;
}

/**
 * Predictive accuracy: forecasts checked against their own stated target on prices after the forecast date. It is separate from
 * win rate (did a trade make money) and from profitability (how much): a formula can be right about direction and still lose to
 * its exit, or be wrong about the target and still make money.
 */
export function forecastAccuracy(forecasts: readonly Forecast[], market: Market, rules: UniversalRules = UNIVERSAL_RULES): ForecastAccuracy {
  const { sessions, tickers, series } = market;
  const session = new Map(sessions.map((d, i) => [d, i])), stock = new Map(tickers.map((t, i) => [t, i]));
  let scored = 0, correct = 0, pending = 0, unverifiable = 0, moved = 0;
  for (const f of forecasts) {
    if (!(f.move > 0) || !(f.sessions >= 1)) throw new Error(`Forecast for ${f.ticker} on ${f.date} has no target`);
    const ti = stock.get(f.ticker), s = session.get(f.date);
    if (ti === undefined || s === undefined) { unverifiable++; continue; }
    if (s + f.sessions > sessions.length - 1) { pending++; continue; }
    const { o, c } = series[ti]!, base = c[s]!, sign = f.direction === "up" ? 1 : -1;
    if (!(base > 0)) { unverifiable++; continue; }
    let best = -Infinity, end: number | null = null, last = base, split = false;
    for (let k = s + 1; k <= s + f.sessions; k++) {
      const close = c[k]!;
      if (Number.isNaN(close)) continue;
      if (suspectedSplit(last, o[k]!)) { split = true; break; }
      last = close; end = (close / base - 1) * sign; best = Math.max(best, end);
    }
    if (split || end === null) { unverifiable++; continue; }
    scored++; moved += end;
    if (best >= f.move) correct++;
  }
  return { stated: forecasts.length, scored, correct, rate: scored ? correct / scored : null, range: likelyRange(correct, scored, rules), evidence: evidenceFor(scored, rules),
    averageRealisedMove: scored ? moved / scored : null, pending, unverifiable };
}
