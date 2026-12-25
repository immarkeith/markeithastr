import { supabaseAdmin } from "../integrations/supabase/client.server.js";
import type { ArchiveSpec } from "./archive-registry.js";
import type { DailyArchiveRecord, DailyArchiveStore } from "./daily-archive.js";
import type { DailyBar } from "./types.js";

/** Service-only database side of the daily-bar backup: reads stored bars in pages and keeps the index of verified Drive files. It deletes nothing. */
export class SupabaseDailyArchiveStore implements DailyArchiveStore {
  constructor(private readonly db: typeof supabaseAdmin = supabaseAdmin) {}
  async records(): Promise<DailyArchiveRecord[]> {
    const { data, error } = await this.db.from("daily_archives").select("*").order("range_start").range(0, 999);
    if (error) throw new Error(`Daily archive index read failed: ${error.message}`);
    return data.map(({ created_at: _created, ...r }) => ({ ...r, zip_bytes: Number(r.zip_bytes), row_count: Number(r.row_count), database_rows: Number(r.database_rows), status: r.status as DailyArchiveRecord["status"] }));
  }
  async save(record: DailyArchiveRecord): Promise<void> {
    const { error } = await this.db.from("daily_archives").upsert(record, { onConflict: "id" });
    if (error) throw new Error(`Daily archive index write failed: ${error.message}`);
  }
  async countBars(start: string, end: string | null): Promise<number> {
    let query = this.db.from("daily_bars").select("ticker", { count: "exact", head: true }).gte("bar_date", start);
    if (end) query = query.lte("bar_date", end);
    const { count, error } = await query;
    if (error || count === null) throw new Error(`Cannot count stored daily bars: ${error?.message ?? "no count returned"}`);
    return count;
  }
  async readBars(start: string, end: string | null): Promise<DailyBar[]> {
    const rows: DailyBar[] = [];
    for (let from = 0; ; from += 1000) {
      let query = this.db.from("daily_bars").select("ticker,bar_date,open,high,low,close,volume").gte("bar_date", start);
      if (end) query = query.lte("bar_date", end);
      const { data, error } = await query.order("ticker").order("bar_date").range(from, from + 999);
      if (error) throw new Error(`Stored daily bars read failed: ${error.message}`);
      for (const b of data) rows.push({ ticker: b.ticker, bar_date: b.bar_date, open: Number(b.open), high: Number(b.high), low: Number(b.low), close: Number(b.close), volume: Number(b.volume) });
      if (data.length < 1000) return rows;
    }
  }
}
/** Every verified daily file ASTR has written, as archive registrations the history reader understands. */
export const indexedSpecs = (records: DailyArchiveRecord[]): Array<ArchiveSpec & { supersedes: string | null; rowsInDatabase: boolean }> => records.map((r) => ({
  // These files are ASTR's continuation of the original file, so they belong to that dataset and to no other.
  priceBasis: "mixed_legacy" as const, id: r.id, driveFileId: r.drive_file_id, zipSha256: r.zip_sha256, csvName: r.csv_name, csvSha256: r.csv_sha256, rowCount: r.row_count, tickerCount: r.ticker_count,
  firstDate: r.first_date, lastDate: r.last_date, supersedes: r.supersedes, rowsInDatabase: r.rows_in_database }));
