import { expect, it } from "vitest";
import { buildMarket } from "./market";
import { adjustForSplits, parseSplits, setAsideSplits } from "./raw-prices";

const bar = (ticker: string, bar_date: string, p: number) => ({ ticker, bar_date, open: p, high: p, low: p, close: p, volume: 100 });
const splits = parseSplits(['{"type":"reverse_splits","symbol":"ODD","ex_date":"2026-01-06","new_rate":1,"old_rate":7}', '{"type":"forward_splits","symbol":"TWO","ex_date":"2026-01-06","new_rate":2,"old_rate":1}', '{"type":"cash_dividends","symbol":"TWO","ex_date":"2026-01-06","rate":1}'].join("\n"));

it("never lets an unusual reverse split pass as a gain, and leaves the ones the engines already recognise to them", () => {
  const rows = ["2026-01-05", "2026-01-06"].flatMap((d, i) => [bar("SPY", d, 100), bar("ODD", d, i ? 7 : 1), bar("TWO", d, i ? 50 : 100)]);
  const market = buildMarket(rows, "SPY", "2026-01-06");
  expect(setAsideSplits(market, splits)).toBe(1);
  const col = (t: string) => Array.from(market.series[market.tickers.indexOf(t)]!.c);
  expect(col("ODD")).toEqual([1, NaN]);
  expect(col("TWO")).toEqual([100, 50]);
});
it("restates earlier prices so a two-for-one split is neither a gain nor a loss", () => {
  const [before, after] = adjustForSplits([bar("TWO", "2026-01-05", 100), bar("TWO", "2026-01-06", 50)], splits);
  expect(before).toMatchObject({ close: 50, volume: 200 });
  expect(after).toMatchObject({ close: 50, volume: 100 });
});
