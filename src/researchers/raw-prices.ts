import type { DailyBar } from "../market-data/types";
import type { Market } from "./market";
import { suspectedSplit } from "./short-term/spike";

/**
 * Raw prices are what really traded, so a share split shows up as a jump that is not a gain or a loss. The recorded splits are
 * kept apart from the prices and used in two ways, neither of which lets a later event change an earlier decision.
 */
export interface RecordedSplit { ticker: string; date: string; /** New shares per old share: 4 for a four-for-one split, 0.1 for a one-for-ten reverse split. */ ratio: number }

const SPLIT_TYPES = new Set(["forward_splits", "reverse_splits", "unit_splits", "stock_dividends"]);
/** Splits from the corporate-action lines. Stock dividends count: they add shares the same way. */
export function parseSplits(jsonl: string): RecordedSplit[] {
  const out = new Map<string, RecordedSplit>();
  for (const line of jsonl.split("\n")) {
    if (!line) continue;
    const r = JSON.parse(line) as Record<string, unknown>;
    if (!SPLIT_TYPES.has(String(r["type"]))) continue;
    const ticker = String(r["symbol"] ?? r["old_symbol"] ?? ""), date = String(r["ex_date"] ?? r["effective_date"] ?? r["process_date"] ?? "");
    const ratio = r["type"] === "stock_dividends" ? 1 + Number(r["rate"]) : Number(r["new_rate"]) / Number(r["old_rate"]);
    if (!ticker || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(ratio) || ratio <= 0 || ratio === 1) continue;
    out.set(`${ticker}|${date}`, { ticker, date, ratio });
  }
  return [...out.values()];
}
/**
 * The replay engines already set aside a trade whose price jumps by a common split factor. Unusual factors (one-for-seven,
 * one-for-thirty-five) would pass as a huge gain. On those recorded days the bar is treated as absent, which every engine already
 * handles: a trade held across it is left unresolved, and no signal is made until the measuring windows are past it.
 */
export function setAsideSplits(market: Market, splits: readonly RecordedSplit[]): number {
  const at = new Map(market.sessions.map((d, i) => [d, i])), index = new Map(market.tickers.map((t, i) => [t, i]));
  let blanked = 0;
  for (const split of splits) {
    const i = at.get(split.date), n = index.get(split.ticker);
    if (i === undefined || n === undefined || i === 0 || (split.ratio > 0.9 && split.ratio < 1.1)) continue;
    const s = market.series[n]!;
    let k = i - 1;
    while (k > 0 && Number.isNaN(s.c[k]!)) k--;
    if (Number.isNaN(s.c[i]!) || suspectedSplit(s.c[k]!, s.o[i]!)) continue;
    for (const column of [s.o, s.h, s.l, s.c, s.v]) column[i] = NaN;
    blanked++;
  }
  return blanked;
}
/** Earlier prices restated in later shares. Only for a researcher that uses no absolute price level, where the restatement cannot leak anything. */
export function adjustForSplits(bars: readonly DailyBar[], splits: readonly RecordedSplit[]): DailyBar[] {
  const by = new Map<string, RecordedSplit[]>();
  for (const s of splits) by.set(s.ticker, [...(by.get(s.ticker) ?? []), s]);
  return bars.map((b) => {
    const factor = (by.get(b.ticker) ?? []).reduce((f, s) => s.date > b.bar_date ? f * s.ratio : f, 1);
    return factor === 1 ? b : { ...b, open: b.open / factor, high: b.high / factor, low: b.low / factor, close: b.close / factor, volume: b.volume * factor };
  });
}
