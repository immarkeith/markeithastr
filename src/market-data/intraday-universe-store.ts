import { supabaseAdmin } from "../integrations/supabase/client.server.js";
import { chunks } from "./gaps.js";
import { emptyBaseline, type ScreenBaseline, type UniverseRow } from "./retention-screen.js";

/** Service-only access to the whole-market screening baselines and the fifteen-minute retention list. */
export class IntradayUniverseStore {
  constructor(private readonly db: typeof supabaseAdmin = supabaseAdmin) {}
  async readAll(): Promise<UniverseRow[]> {
    const rows: UniverseRow[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.db.from("intraday_universe").select("ticker,as_of,baseline,retained,automatic,reasons,first_qualified,last_qualified").order("ticker").range(from, from + 999);
      if (error) throw new Error(`Retention list read failed: ${error.message}`);
      for (const r of data) rows.push({ ...r, baseline: { ...emptyBaseline(), ...(r.baseline as Partial<ScreenBaseline> | null ?? {}) } });
      if (data.length < 1000) break;
    }
    return rows;
  }
  async upsert(rows: UniverseRow[]): Promise<number> {
    const stamp = new Date().toISOString();
    for (const batch of chunks(rows, 500)) {
      const { error } = await this.db.from("intraday_universe").upsert(batch.map((r) => ({ ...r, baseline: { ...r.baseline }, updated_at: stamp })), { onConflict: "ticker" });
      if (error) throw new Error(`Retention list write failed: ${error.message}`);
    }
    return rows.length;
  }
  /** The first time a stock qualifies on a session is kept; later passes and recovered earlier bars never move it. */
  async recordQualifications(session: string, at: string, qualified: Map<string, string[]>): Promise<void> {
    const rows = [...qualified].filter(([, groups]) => groups.length).map(([ticker, groups]) => ({ session_date: session, ticker, qualified_at: at, reasons: [...groups].sort() }));
    for (const batch of chunks(rows, 500)) {
      const { error } = await this.db.from("intraday_qualifications").upsert(batch, { onConflict: "session_date,ticker", ignoreDuplicates: true });
      if (error) throw new Error(`Qualification times were not recorded: ${error.message}`);
    }
  }
}
