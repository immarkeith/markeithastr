import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { assertDateString } from "./calendar.js";
import type { DailyBar } from "./types.js";

export const BAR_HEADER = "ticker,bar_date,open,high,low,close,volume";
export function validateBar(row: DailyBar): DailyBar {
  assertDateString(row.bar_date, "bar date");
  if (!/^[A-Z][A-Z0-9.-]{0,14}$/.test(row.ticker) ||
      ![row.open, row.high, row.low, row.close, row.volume].every(Number.isFinite) ||
      Math.min(row.open, row.high, row.low, row.close) <= 0 || row.volume < 0 ||
      row.low > Math.min(row.open, row.close) || row.high < Math.max(row.open, row.close) || row.low > row.high) {
    throw new Error(`Invalid market bar: ${row.ticker} ${row.bar_date}`);
  }
  return row;
}
/** Headered archives and legacy headerless CSVs share one bounded streaming reader. */
export async function eachBarCsv(path: string, visit: (row: DailyBar) => void): Promise<void> {
  const input = createReadStream(path);
  const lines = createInterface({ input, crlfDelay: Infinity });
  let lineNumber = 0;
  try {
    for await (const line of lines) {
      lineNumber++;
      if (lineNumber === 1 && line === BAR_HEADER) continue;
      if (!line) continue;
      const p = line.split(",");
      if (p.length !== 7) throw new Error(`Invalid CSV at line ${lineNumber}`);
      visit(validateBar({ ticker: p[0]!, bar_date: p[1]!, open: Number(p[2]), high: Number(p[3]), low: Number(p[4]), close: Number(p[5]), volume: Number(p[6]) }));
    }
  } finally { lines.close(); input.destroy(); }
}
export function sameBar(a: DailyBar, b: DailyBar): boolean {
  return a.ticker === b.ticker && a.bar_date === b.bar_date && a.open === b.open && a.high === b.high && a.low === b.low && a.close === b.close && a.volume === b.volume;
}
/** Only provider class-share punctuation is normalized; historical corporate renames are never guessed. */
export const providerTicker = (ticker: string): string => /^(BRK|BF)-[AB]$/.test(ticker) ? ticker.replace("-", ".") : ticker;
