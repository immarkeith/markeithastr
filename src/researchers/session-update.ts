import { DETAIL_MS } from "../market-data/intraday";
import type { IntradayBar } from "../market-data/types";
import { REVIEW_WINDOWS, startingFloor } from "./universal/discovery";

/**
 * The researchers' update after each fifteen-minute pull. It uses only bars that have finished and arrived, and keeps the first
 * time each thing was seen, so the day's record is what was known then and a later pull cannot rewrite it. It watches; it does
 * not trade: rules that need the closing price still wait for the after-close run.
 */
export interface OpenPosition { version: string; department: string; ticker: string; buyDate: string; entry: number; stop: number }
export interface StopTouch { version: string; ticker: string; stop: number; /** End of the bar whose low reached the stop. */ at: string; seenAt: string }
export interface SessionMove { department: string; ticker: string; /** End of the bar whose close reached the floor. */ at: string; gainPct: number; floorPct: number; seenAt: string }
export interface SessionRecord { session: string; feed: "sip"; updates: Array<{ at: string; barsThrough: string }>; stopTouches: StopTouch[]; moves: SessionMove[]; positions: Array<{ version: string; ticker: string; price: number; gainPct: number }> }
export const emptySession = (session: string): SessionRecord => ({ session, feed: "sip", updates: [], stopTouches: [], moves: [], positions: [] });

export function updateSession(record: SessionRecord, input: { bars: readonly IntradayBar[]; previousClose: ReadonlyMap<string, number>; positions: readonly OpenPosition[]; /** A stock's own learned floor, when it has one. */ floor?: (department: string, ticker: string) => number | undefined; /** Departments with their own stock list look only at it. */ universe?: ReadonlyMap<string, ReadonlySet<string>>; now: Date }): { record: SessionRecord; newMoves: number; newTouches: number } {
  const by = new Map<string, IntradayBar[]>(), seenAt = input.now.toISOString();
  for (const b of input.bars) { const l = by.get(b.ticker); if (l) l.push(b); else by.set(b.ticker, [b]); }
  for (const l of by.values()) l.sort((a, b) => a.bar_time < b.bar_time ? -1 : 1);
  const end = (b: IntradayBar) => new Date(Date.parse(b.bar_time) + DETAIL_MS).toISOString();
  const through = input.bars.reduce((m, b) => b.bar_time > m ? b.bar_time : m, "");
  if (!through) return { record, newMoves: 0, newTouches: 0 };
  const touched = new Set(record.stopTouches.map((t) => `${t.version}|${t.ticker}`)), moved = new Set(record.moves.map((m) => `${m.department}|${m.ticker}`));
  const stopTouches = [...record.stopTouches], moves = [...record.moves], positions: SessionRecord["positions"] = [];
  for (const p of input.positions) {
    const list = by.get(p.ticker);
    if (!list) continue;
    const hit = list.find((b) => b.low <= p.stop), last = list.at(-1)!;
    if (hit && !touched.has(`${p.version}|${p.ticker}`)) stopTouches.push({ version: p.version, ticker: p.ticker, stop: p.stop, at: end(hit), seenAt });
    positions.push({ version: p.version, ticker: p.ticker, price: last.close, gainPct: Number(((last.close / p.entry - 1) * 100).toFixed(3)) });
  }
  for (const [department, window] of Object.entries(REVIEW_WINDOWS)) for (const [ticker, list] of by) {
    const before = input.previousClose.get(ticker);
    if (input.universe?.get(department)?.has(ticker) === false) continue;
    if (!before || moved.has(`${department}|${ticker}`)) continue;
    const floor = Math.min(startingFloor(window), input.floor?.(department, ticker) ?? Infinity), hit = list.find((b) => b.close / before - 1 >= floor);
    if (hit) moves.push({ department, ticker, at: end(hit), gainPct: Number(((hit.close / before - 1) * 100).toFixed(3)), floorPct: Number((floor * 100).toFixed(3)), seenAt });
  }
  return { record: { ...record, updates: [...record.updates, { at: seenAt, barsThrough: new Date(Date.parse(through) + DETAIL_MS).toISOString() }], stopTouches, moves, positions }, newMoves: moves.length - record.moves.length, newTouches: stopTouches.length - record.stopTouches.length };
}
