import { supabaseAdmin } from "../integrations/supabase/client.server.js";
import { addUtcDays, easternDateTimeToUtc } from "./calendar.js";
import { chunks } from "./gaps.js";
import type { ArchiveRecord, ArchiveStatus, IntradayArchiveStore, Qualification } from "./intraday-archive.js";
import type { IntradayHistorySource } from "./intraday-history.js";
import { UniversalIntradayStore } from "./intraday-store.js";
import type { IntradayBar } from "./types.js";

const day = (session: string) => [easternDateTimeToUtc(session, "00:00").toISOString(), easternDateTimeToUtc(addUtcDays(session, 1), "00:00").toISOString()] as const;
const toBar = (b: { ticker: string; bar_time: string; open: number; high: number; low: number; close: number; volume: number }): IntradayBar =>
  ({ ticker: b.ticker, bar_time: new Date(b.bar_time).toISOString(), open: Number(b.open), high: Number(b.high), low: Number(b.low), close: Number(b.close), volume: Number(b.volume) });
/** Service-only database side of the fifteen-minute archive: reads in pages, deletes only whole verified trading dates. */
export class SupabaseIntradayArchiveStore implements IntradayArchiveStore, IntradayHistorySource {
  constructor(private readonly db: typeof supabaseAdmin = supabaseAdmin) {}
  async sessionCounts(): Promise<Map<string, number>> {
    const { data, error } = await this.db.rpc("intraday_session_counts");
    if (error) throw new Error(`Cannot count stored sessions: ${error.message}`);
    return new Map(data.map((r) => [r.session_date, Number(r.bar_count)]));
  }
  async readRange(start: string, end: string, tickers?: string[]): Promise<IntradayBar[]> {
    const rows: IntradayBar[] = [];
    for (const batch of tickers ? chunks(tickers, 100) : [null]) for (let from = 0; ; from += 1000) {
      let query = this.db.from("intraday_bars_15m").select("ticker,bar_time,open,high,low,close,volume").gte("bar_time", start).lt("bar_time", end);
      if (batch) query = query.in("ticker", batch);
      const { data, error } = await query.order("ticker").order("bar_time").range(from, from + 999);
      if (error) throw new Error(`Intraday read failed: ${error.message}`);
      for (const b of data) rows.push(toBar(b));
      if (data.length < 1000) break;
    }
    return rows;
  }
  readSession(session: string): Promise<IntradayBar[]> { return this.readRange(...day(session)); }
  async readQualifications(first: string, last: string): Promise<Qualification[]> {
    const rows: Qualification[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.db.from("intraday_qualifications").select("session_date,ticker,qualified_at,reasons").gte("session_date", first).lte("session_date", last)
        .order("session_date").order("ticker").range(from, from + 999);
      if (error) throw new Error(`Qualification read failed: ${error.message}`);
      rows.push(...data);
      if (data.length < 1000) return rows;
    }
  }
  async archives(): Promise<ArchiveRecord[]> {
    const { data, error } = await this.db.from("intraday_archives").select("*").order("first_session").range(0, 999);
    if (error) throw new Error(`Archive index read failed: ${error.message}`);
    return data.map(({ created_at: _created, ...r }) => ({ ...r, row_count: Number(r.row_count), sessions: r.sessions as Record<string, number>, status: r.status as ArchiveStatus }));
  }
  async saveArchive(record: ArchiveRecord): Promise<void> {
    const { error } = await this.db.from("intraday_archives").upsert(record, { onConflict: "id" });
    if (error) throw new Error(`Archive index write failed: ${error.message}`);
  }
  async setStatus(id: string, status: ArchiveStatus, prunedAt: string | null): Promise<void> {
    const { error } = await this.db.from("intraday_archives").update({ status, pruned_at: prunedAt }).eq("id", id);
    if (error) throw new Error(`Archive index update failed: ${error.message}`);
  }
  deleteSession(session: string): Promise<number> { return new UniversalIntradayStore(this.db).deleteRange("15Min", ...day(session)); }
  async deleteQualifications(first: string, last: string): Promise<number> {
    const { count, error } = await this.db.from("intraday_qualifications").delete({ count: "exact" }).gte("session_date", first).lte("session_date", last);
    if (error) throw new Error(`Qualification cleanup failed: ${error.message}`);
    return count ?? 0;
  }
}
