import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { BAR_HEADER, sameBar, validateBar } from "./bar-csv.js";
import { addUtcDays, assertDateString } from "./calendar.js";
import { chunks } from "./gaps.js";
import { barKey, type DailyBar } from "./types.js";

/** Trading dates from the owner's recovery list: a CSV whose header names a `date` column. Duplicates collapse; order is ascending. */
export function parseRecoveryQueue(text: string): string[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const column = (lines.shift() ?? "").split(",").map((h) => h.trim().toLowerCase()).indexOf("date");
  if (column < 0) throw new Error("The recovery list needs a 'date' column");
  const dates = new Set<string>();
  for (const line of lines) { const date = (line.split(",")[column] ?? "").trim(); assertDateString(date, "recovery list date"); dates.add(date); }
  if (!dates.size) throw new Error("The recovery list is empty");
  return [...dates].sort();
}

/** Reads a ticker-sorted archive CSV once, front to back, handing out each batch of stocks as the caller reaches it. */
export function sortedBarCursor(path: string) {
  const input = createReadStream(path), lines = createInterface({ input, crlfDelay: Infinity }), rows = lines[Symbol.asyncIterator]();
  let n = 0, pending: DailyBar | null | undefined, reached = "";
  async function next(): Promise<DailyBar | null> {
    for (;;) {
      const step = await rows.next();
      if (step.done) return null;
      n++;
      const line = step.value;
      if (!line || (n === 1 && line === BAR_HEADER)) continue;
      const p = line.split(",");
      if (p.length !== 7) throw new Error(`Invalid archive CSV at line ${n}`);
      return validateBar({ ticker: p[0]!, bar_date: p[1]!, open: Number(p[2]), high: Number(p[3]), low: Number(p[4]), close: Number(p[5]), volume: Number(p[6]) });
    }
  }
  return {
    /** Every remaining row whose ticker sorts at or before `lastTicker`. Calls must move forward through the ticker order. */
    async through(lastTicker: string, visit: (bar: DailyBar) => void): Promise<void> {
      if (lastTicker < reached) throw new Error("Archive batches must be read in ticker order");
      reached = lastTicker;
      if (pending === undefined) pending = await next();
      while (pending && pending.ticker <= lastTicker) { visit(pending); pending = await next(); }
    },
    close(): void { lines.close(); input.destroy(); },
  };
}

export interface DailyRecoveryOptions {
  client: { getDailyBars(tickers: string[], start: string, endExclusive: string, onInvalid?: (ticker: string) => void): Promise<DailyBar[]> };
  /** Trading dates to re-pull for the whole stock list. */
  dates: string[]; tickers: string[];
  /** Every bar ASTR already holds (Drive archive or database) for these stocks on the listed dates. Called in ascending ticker order. */
  existing(batch: string[], dates: Set<string>): Promise<Map<string, DailyBar>>;
  save(bars: DailyBar[]): Promise<void>;
  write: boolean;
  /** Clock time (ms) after which no new batch is started. */
  deadline?: number; batchSize?: number; log?: (line: string) => void;
}
export interface DailyRecoveryReport {
  dates: number; firstDate: string; lastDate: string; stocksScanned: number; barsReturned: number;
  /** Returned bars identical to the copy already held. */
  alreadyHeld: number;
  /** Returned bars whose prices differ from the held copy. The held copy is kept; nothing is overwritten. */
  conflicts: number; conflictSamples: string[];
  /** Of the conflicts, those where every price matches and only the share volume differs. */
  volumeOnlyConflicts: number;
  /** Returned bars that fail the price sanity rules, so they are not saved. */
  rejected: number; missingFound: number; saved: number; datesRecovered: number;
  failedBatches: Array<{ batch: number; reason: string }>; stopped: string | null;
}
/**
 * Whole-list re-pull of specific trading dates. A returned bar is saved only when ASTR holds no bar for that stock and date; a
 * held bar is never replaced, and a disagreement is counted and sampled. Running it again repeats the comparison and saves only
 * what is still missing, so an interrupted run is simply started again.
 */
export async function recoverDaily(o: DailyRecoveryOptions): Promise<DailyRecoveryReport> {
  const dates = [...new Set(o.dates)].sort(), wanted = new Set(dates);
  if (!dates.length) throw new Error("No dates to recover");
  const tickers = [...new Set(o.tickers)].filter((t) => /^[A-Z][A-Z0-9.-]{0,14}$/.test(t)).sort();
  const report: DailyRecoveryReport = { dates: dates.length, firstDate: dates[0]!, lastDate: dates.at(-1)!, stocksScanned: 0, barsReturned: 0, alreadyHeld: 0, conflicts: 0, conflictSamples: [], volumeOnlyConflicts: 0,
    rejected: 0, missingFound: 0, saved: 0, datesRecovered: 0, failedBatches: [], stopped: null };
  const recoveredDates = new Set<string>(), batches = chunks(tickers, o.batchSize ?? 100);
  let number = 0;
  for (const batch of batches) {
    number++;
    if (o.deadline && Date.now() >= o.deadline) { report.stopped = "Time limit reached; run again to continue"; break; }
    const held = await o.existing(batch, wanted);
    try {
      const missing: DailyBar[] = [];
      for (const bar of await o.client.getDailyBars(batch, report.firstDate, addUtcDays(report.lastDate, 1), () => { report.rejected++; })) {
        if (!wanted.has(bar.bar_date)) continue;
        report.barsReturned++;
        try { validateBar(bar); } catch { report.rejected++; continue; }
        const mine = held.get(barKey(bar.ticker, bar.bar_date));
        if (!mine) missing.push(bar);
        else if (sameBar(mine, bar)) report.alreadyHeld++;
        else if (sameBar({ ...mine, volume: bar.volume }, bar)) { report.conflicts++; report.volumeOnlyConflicts++; }
        else { report.conflicts++; if (report.conflictSamples.length < 20) report.conflictSamples.push(`${bar.ticker} ${bar.bar_date}: held close ${mine.close}, provider close ${bar.close}`); }
      }
      report.missingFound += missing.length;
      if (o.write && missing.length) { await o.save(missing); report.saved += missing.length; }
      for (const bar of missing) recoveredDates.add(bar.bar_date);
      report.stocksScanned += batch.length;
      o.log?.(`Daily batch ${number}/${batches.length}: ${missing.length} missing bar(s) ${o.write ? "saved" : "found"}`);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "unknown error";
      // Out of room is not retried batch by batch: nothing more can be saved until space is freed.
      if (/storage budget/i.test(reason)) { report.stopped = `${reason} Saved bars are kept; the rest waits for more room.`; break; }
      report.failedBatches.push({ batch: number, reason: reason.slice(0, 200) });
    }
  }
  report.datesRecovered = recoveredDates.size;
  return report;
}
