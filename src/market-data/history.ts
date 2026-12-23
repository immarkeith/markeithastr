import { eachBarCsv, sameBar, validateBar } from "./bar-csv.js";
import { retrieveArchives, type VerifiedArchive } from "./archive-client.js";
import { loadArchiveRegistry } from "./archive-registry.js";
import { barKey, type DailyBar, type TickerRange } from "./types.js";
import type { MarketDataStore } from "./store.js";

export interface DeltaReader { eachBar(endDate: string, visit: (bar: DailyBar) => void, tickers?: string[]): Promise<void> }
/** Archives are mandatory; delta rows supplement them but never replace failed archive retrieval. */
export class UnifiedHistory {
  constructor(readonly archives: VerifiedArchive[], private readonly delta?: DeltaReader) {
    if (!archives.length) throw new Error("Historical archives are required");
  }
  get lastDate(): string { return this.archives.map((a) => a.spec.lastDate).sort().at(-1)!; }
  get ranges(): TickerRange[] {
    const ranges = new Map<string, TickerRange>();
    for (const archive of this.archives) for (const range of archive.ranges) {
      const existing = ranges.get(range.ticker);
      ranges.set(range.ticker, { ticker: range.ticker, first_date: existing && existing.first_date < range.first_date ? existing.first_date : range.first_date,
        last_date: existing && existing.last_date > range.last_date ? existing.last_date : range.last_date });
    }
    return [...ranges.values()];
  }
  async eachBar(end: string, visit: (bar: DailyBar) => void, tickers?: string[]): Promise<void> {
    const selected = tickers ? new Set(tickers) : null;
    for (const archive of this.archives) await eachBarCsv(archive.csvPath, (bar) => {
      if (bar.bar_date <= end && (!selected || selected.has(bar.ticker))) visit(bar);
    });
    if (this.delta) await this.delta.eachBar(end, (bar) => visit(validateBar(bar)), tickers);
  }
  async getBars(tickers: string[], end: string): Promise<DailyBar[]> {
    const rows = new Map<string, DailyBar>();
    await this.eachBar(end, (row) => {
      const key = barKey(row.ticker, row.bar_date), existing = rows.get(key);
      if (existing && !sameBar(existing, row)) throw new Error(`Conflicting historical prices: ${row.ticker} ${row.bar_date}`);
      rows.set(key, row);
    }, tickers);
    return [...rows.values()].sort((a, b) => a.ticker.localeCompare(b.ticker) || a.bar_date.localeCompare(b.bar_date));
  }
  async archiveKeys(start: string, end: string, tickers?: string[]): Promise<Set<string>> {
    const keys = new Set<string>(), selected = tickers ? new Set(tickers) : null;
    for (const a of this.archives) {
      if (a.spec.lastDate < start || a.spec.firstDate > end) continue;
      await eachBarCsv(a.csvPath, (bar) => { if (bar.bar_date >= start && bar.bar_date <= end && (!selected || selected.has(bar.ticker))) keys.add(barKey(bar.ticker, bar.bar_date)); });
    }
    return keys;
  }
}
export async function openHistory(options: { includeDatabase?: boolean; refresh?: boolean; cacheDir?: string } = {}): Promise<UnifiedHistory> {
  const archives = await retrieveArchives(await loadArchiveRegistry(), {
    ...(options.refresh ? { refresh: true } : {}), ...(options.cacheDir ? { cacheDir: options.cacheDir } : {}),
  });
  if (options.includeDatabase === false) return new UnifiedHistory(archives);
  const { SupabaseDailyDeltaReader } = await import("./history-store.js");
  return new UnifiedHistory(archives, new SupabaseDailyDeltaReader());
}
export function archiveAwareStore(store: MarketDataStore, history: UnifiedHistory): MarketDataStore {
  return {
    getBaseline: () => store.getBaseline(),
    getTickerRanges: async () => {
      const ranges = new Map(history.ranges.map((r) => [r.ticker, { ...r }]));
      for (const r of await store.getTickerRanges()) {
        const old = ranges.get(r.ticker);
        ranges.set(r.ticker, { ticker: r.ticker, first_date: old && old.first_date < r.first_date ? old.first_date : r.first_date, last_date: old && old.last_date > r.last_date ? old.last_date : r.last_date });
      }
      return [...ranges.values()];
    },
    getExistingBarKeys: async (start, end, tickers) => new Set([
      ...await history.archiveKeys(start, end, tickers), ...await store.getExistingBarKeys(start, end, tickers),
    ]),
    upsertBars: (bars) => store.upsertBars(bars), upsertGaps: (gaps) => store.upsertGaps(gaps),
    createRun: (mode, start, end) => store.createRun(mode, start, end),
    finishRun: (id, status, summary) => store.finishRun(id, status, summary),
    failRun: (id, start, end, error) => store.failRun(id, start, end, error),
  };
}
