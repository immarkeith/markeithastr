import type {
  Baseline,
  DailyBar,
  GapRecord,
  RunSummary,
  TickerRange,
} from "./types.js";

export type RunStatus = "running" | "completed" | "completed_with_gaps" | "failed";

export interface MarketDataStore {
  getBaseline(): Promise<Baseline>;
  getTickerRanges(): Promise<TickerRange[]>;
  getExistingBarKeys(start: string, end: string, tickers?: string[]): Promise<Set<string>>;
  upsertBars(bars: DailyBar[]): Promise<void>;
  upsertGaps(gaps: GapRecord[]): Promise<void>;
  createRun(mode: RunSummary["mode"], start: string, end: string): Promise<string>;
  finishRun(id: string, status: RunStatus, summary: RunSummary): Promise<void>;
  failRun(id: string, start: string, end: string, error: string): Promise<void>;
}
