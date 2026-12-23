import { barKey, type MarketSession, type TickerRange } from "./types.js";

export interface ExpectedCoverage {
  keys: Set<string>;
  pairCount: number;
}

/**
 * Inside the saved history, only the observed listing span is expected. For a
 * forward catch-up, every known ticker is checked so delistings/halts are
 * explicitly confirmed rather than silently ignored.
 */
export function expectedCoverage(
  tickers: TickerRange[],
  sessions: MarketSession[],
  historicalLastDate: string | null,
): ExpectedCoverage {
  const keys = new Set<string>();
  let pairCount = 0;

  for (const { ticker, first_date: firstDate, last_date: lastDate } of tickers) {
    for (const session of sessions) {
      if (session.date < firstDate) continue;
      const isForwardCatchUp = historicalLastDate !== null && session.date > historicalLastDate;
      if (!isForwardCatchUp && session.date > lastDate) continue;
      keys.add(barKey(ticker, session.date));
      pairCount += 1;
    }
  }

  return { keys, pairCount };
}

export function missingKeys(expected: Set<string>, actual: Set<string>): Set<string> {
  const missing = new Set<string>();
  for (const key of expected) {
    if (!actual.has(key)) missing.add(key);
  }
  return missing;
}

export function splitBarKey(key: string): { ticker: string; barDate: string } {
  const separator = key.indexOf("\u0000");
  if (separator < 1) throw new Error("Invalid internal bar key");
  return {
    ticker: key.slice(0, separator),
    barDate: key.slice(separator + 1),
  };
}

export function chunks<T>(values: T[], size: number): T[][] {
  if (!Number.isInteger(size) || size < 1) throw new Error("Chunk size must be positive");
  const result: T[][] = [];
  for (let index = 0; index < values.length; index += size) {
    result.push(values.slice(index, index + size));
  }
  return result;
}
