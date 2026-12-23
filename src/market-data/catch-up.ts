import type { AlpacaMarketDataClient } from "./alpaca.js";
import { addUtcDays, assertDateString, completedSessions, easternDate } from "./calendar.js";
import { isHeld, type CollectionHold } from "./collection-holds.js";
import { chunks, expectedCoverage, missingKeys, splitBarKey } from "./gaps.js";
import type { MarketDataStore } from "./store.js";
import {
  barKey,
  type CatchUpResult,
  type DailyBar,
  type GapRecord,
  type RunSummary,
} from "./types.js";

export interface CatchUpOptions {
  now?: Date;
  /** Terminal date of the verified shared archive; never a guessed startup date. */
  archiveLastDate?: string;
  /** Sessions awaiting owner approval. Skipped by automatic runs; an explicit start is the approved pull. */
  approvalHolds?: CollectionHold[];
  start?: string;
  end?: string;
  mode?: "catch-up" | "daily";
  batchSize?: number;
  /** Explicitly reviewed additions to the dynamic research universe; existing bars are still reused. */
  additionalTickers?: string[];
  /** Bounds a reviewed addition run to only those symbols instead of scanning the whole shared history. */
  onlyAdditionalTickers?: boolean;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function runCatchUp(
  client: AlpacaMarketDataClient,
  store: MarketDataStore,
  options: CatchUpOptions = {},
): Promise<CatchUpResult> {
  const now = options.now ?? new Date();
  const before = await store.getBaseline();
  const lastDate = [before.last_date, options.archiveLastDate].filter((d): d is string => Boolean(d)).sort().at(-1);
  if (!lastDate) throw new Error("daily_bars is empty and no verified archive baseline is available");
  const end = options.end ?? easternDate(now);
  const next = addUtcDays(lastDate, 1);
  const start = options.start ?? (next > end ? end : next);
  assertDateString(start, "catch-up start");
  assertDateString(end, "catch-up end");
  if (start > end) throw new Error(`Catch-up start ${start} is after end ${end}`);

  const mode = options.mode ?? "catch-up";
  const batchSize = options.batchSize ?? 100;
  const runId = await store.createRun(mode, start, end);

  try {
    const calendar = await client.getCalendar(start, end);
    const holds = options.start ? [] : options.approvalHolds ?? [];
    const completed = completedSessions(calendar, now).filter((session) => session.date <= end);
    const sessions = completed.filter((session) => !isHeld(session.date, holds));
    const heldSessions = completed.filter((session) => isHeld(session.date, holds)).map((session) => session.date);
    const fetchStart = sessions[0]?.date ?? start;
    const emptySummary: RunSummary = {
      mode,
      requestedStart: start,
      requestedEnd: end,
      expectedSessions: sessions.length,
      tickersScanned: 0,
      barsReceived: 0,
      barsWritten: 0,
      gapsFound: 0,
      verifiedNoBar: 0,
      unresolvedGaps: 0,
      errorCount: 0,
      details: { sessions: sessions.map((session) => session.date), heldSessions },
    };

    if (sessions.length === 0) {
      const after = await store.getBaseline();
      await store.finishRun(runId, "completed", emptySummary);
      return { ...emptySummary, runId, before, after, newBars: 0 };
    }

    const requestedAdditions = [...new Set((options.additionalTickers ?? []).map((ticker) => ticker.toUpperCase()))]
      .filter((ticker) => /^[A-Z][A-Z0-9.-]{0,14}$/.test(ticker));
    const [storedTickers, existingKeys] = await Promise.all([
      store.getTickerRanges(),
      store.getExistingBarKeys(fetchStart, sessions[sessions.length - 1]?.date ?? end, options.onlyAdditionalTickers ? requestedAdditions : undefined),
    ]);
    const lastSession = sessions[sessions.length - 1]?.date ?? end;
    const known = new Set(storedTickers.map(({ ticker }) => ticker));
    const additions = requestedAdditions.filter((ticker) => !known.has(ticker))
      .map((ticker) => ({ ticker, first_date: start, last_date: lastSession }));
    const selectedStored = options.onlyAdditionalTickers ? storedTickers.filter(({ ticker }) => requestedAdditions.includes(ticker)) : storedTickers;
    const tickers = [...selectedStored, ...additions];
    const expected = expectedCoverage(tickers, sessions, lastDate);
    const missingBefore = missingKeys(expected.keys, existingKeys);
    const tickersToFetch = tickers.filter(({ ticker }) =>
      sessions.some((session) => missingBefore.has(barKey(ticker, session.date))),
    );

    const fetched = new Map<string, DailyBar>();
    const successfulTickers = new Set<string>();
    const failedTickers = new Set<string>();
    const failures: Array<{ batch: number; tickers: number; error: string }> = [];
    let batchNumber = 0;

    for (const batch of chunks(tickersToFetch, batchSize)) {
      batchNumber += 1;
      try {
        const bars = await client.getDailyBars(
          batch.map(({ ticker }) => ticker),
          fetchStart,
          addUtcDays(sessions[sessions.length - 1]?.date ?? end, 1),
        );
        const newBars = bars.filter((bar) => {
          const key = barKey(bar.ticker, bar.bar_date);
          return expected.keys.has(key) && !existingKeys.has(key);
        });
        await store.upsertBars(newBars);
        // Only committed data counts as recovered. A failed save must not report phantom coverage.
        for (const bar of newBars) fetched.set(barKey(bar.ticker, bar.bar_date), bar);
        for (const { ticker } of batch) successfulTickers.add(ticker);
      } catch (error) {
        const message = errorMessage(error).slice(0, 1000);
        failures.push({ batch: batchNumber, tickers: batch.length, error: message });
        for (const { ticker } of batch) failedTickers.add(ticker);
      }
    }

    const actualAfter = new Set([...existingKeys, ...fetched.keys()]);
    const missingAfter = missingKeys(expected.keys, actualAfter);
    const attemptTime = now.toISOString();
    const gapRecords: GapRecord[] = [];
    let verifiedNoBar = 0;
    let unresolvedGaps = 0;

    for (const key of missingBefore) {
      const { ticker, barDate } = splitBarKey(key);
      if (fetched.has(key)) {
        gapRecords.push({
          ticker,
          bar_date: barDate,
          status: "resolved",
          attempts: 1,
          last_attempt_at: attemptTime,
          resolved_at: attemptTime,
          last_error: null,
        });
      }
    }

    for (const key of missingAfter) {
      const { ticker, barDate } = splitBarKey(key);
      if (successfulTickers.has(ticker)) {
        verifiedNoBar += 1;
        gapRecords.push({
          ticker,
          bar_date: barDate,
          status: "verified_no_bar",
          attempts: 1,
          last_attempt_at: attemptTime,
          resolved_at: null,
          last_error: null,
        });
      } else {
        unresolvedGaps += 1;
        gapRecords.push({
          ticker,
          bar_date: barDate,
          status: "error",
          attempts: 1,
          last_attempt_at: attemptTime,
          resolved_at: null,
          last_error: failedTickers.has(ticker) ? "Alpaca batch failed; retry required" : "Coverage was not checked",
        });
      }
    }
    await store.upsertGaps(gapRecords);

    const newBars = [...fetched.keys()].filter((key) => !existingKeys.has(key)).length;
    const summary: RunSummary = {
      mode,
      requestedStart: start,
      requestedEnd: end,
      expectedSessions: sessions.length,
      tickersScanned: tickersToFetch.length,
      barsReceived: fetched.size,
      barsWritten: fetched.size,
      gapsFound: missingBefore.size,
      verifiedNoBar,
      unresolvedGaps,
      errorCount: failures.length,
      details: {
        sessions: sessions.map((session) => session.date),
        heldSessions,
        feed: "iex",
        adjustment: "raw",
        newBars,
        additionalTickers: additions.map(({ ticker }) => ticker),
        failedBatches: failures,
      },
    };

    const after = await store.getBaseline();
    const expectedRowCount = before.row_count + newBars;
    if (after.row_count !== expectedRowCount) {
      const integritySummary: RunSummary = {
        ...summary,
        unresolvedGaps: summary.unresolvedGaps + 1,
        errorCount: summary.errorCount + 1,
        details: {
          ...summary.details,
          integrityError: `Expected ${expectedRowCount} rows after catch-up but found ${after.row_count}`,
        },
      };
      await store.finishRun(runId, "failed", integritySummary);
      throw new Error(String(integritySummary.details?.["integrityError"]));
    }

    await store.finishRun(runId, unresolvedGaps === 0 ? "completed" : "completed_with_gaps", summary);
    return { ...summary, runId, before, after, newBars };
  } catch (error) {
    try {
      await store.failRun(runId, start, end, errorMessage(error));
    } catch {
      // Preserve the original ingestion error if audit finalization also fails.
    }
    throw error;
  }
}
