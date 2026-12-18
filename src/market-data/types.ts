export const MARKET_TIME_ZONE = "America/New_York";

export interface DailyBar {
  ticker: string;
  bar_date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type IntradayTimeframe = "5Min" | "15Min" | "1Hour";

export interface IntradayBar {
  ticker: string;
  bar_time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketSession {
  date: string;
  open: string;
  close: string;
}

export interface TickerRange {
  ticker: string;
  first_date: string;
  last_date: string;
}

export interface Baseline {
  row_count: number;
  ticker_count: number;
  first_date: string | null;
  last_date: string | null;
}

export type GapStatus = "pending" | "resolved" | "verified_no_bar" | "error";

export interface GapRecord {
  ticker: string;
  bar_date: string;
  status: GapStatus;
  attempts: number;
  last_attempt_at: string;
  resolved_at: string | null;
  last_error: string | null;
}

export interface RunRecord {
  id: string;
}

export interface RunSummary {
  mode: "catch-up" | "daily" | "verify";
  requestedStart: string;
  requestedEnd: string;
  expectedSessions: number;
  tickersScanned: number;
  barsReceived: number;
  barsWritten: number;
  gapsFound: number;
  verifiedNoBar: number;
  unresolvedGaps: number;
  errorCount: number;
  details?: Record<string, unknown>;
}

export interface CatchUpResult extends RunSummary {
  runId: string;
  before: Baseline;
  after: Baseline;
  newBars: number;
}

export function barKey(ticker: string, barDate: string): string {
  return `${ticker}\u0000${barDate}`;
}
