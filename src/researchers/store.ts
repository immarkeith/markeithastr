import { supabaseAdmin } from "../integrations/supabase/client.server";
import type { Json } from "../integrations/supabase/types";
import { canonical, storageCapacity, type Snapshot } from "../sports-research/storage";

/** Append-only saved results for every researcher after Sports: formulas, run summaries, P&L curves and trade histories. */
export class ResearcherResultsStore {
  constructor(private readonly db: typeof supabaseAdmin = supabaseAdmin) {}

  async get(recordKey: string): Promise<Snapshot | null> {
    const { data, error } = await this.db.from("researcher_results").select("payload").eq("record_key", recordKey).maybeSingle();
    if (error) throw new Error(`Researcher result read failed: ${error.message}`);
    return data ? data.payload as Snapshot : null;
  }

  /** Exact retries are verified and add nothing; a changed payload under an existing key is refused. */
  async append(records: Array<{ key: string; payload: Snapshot }>, budgetBytes: number) {
    const report = await this.db.rpc("sports_storage_report");
    if (report.error) throw new Error(`Storage report failed: ${report.error.message}`);
    const databaseBytes = Number((report.data as { database_bytes?: number } | null)?.database_bytes);
    if (storageCapacity(databaseBytes, budgetBytes).paused) throw new Error("Research paused: storage budget reached; no data was deleted");
    let appended = 0, unchanged = 0, bytes = 0;
    for (const record of records) {
      const text = canonical(record.payload);
      const existing = await this.get(record.key);
      if (existing) {
        if (canonical(existing) !== text) throw new Error(`Record ${record.key} already exists with different contents; use a new version key`);
        unchanged++;
        continue;
      }
      bytes += text.length;
      if (databaseBytes + bytes > budgetBytes) throw new Error("Research paused: write would exceed the storage budget; no data was deleted");
      const { error } = await this.db.from("researcher_results").insert({ record_key: record.key, payload: record.payload as NonNullable<Json> });
      if (error) throw new Error(`Researcher result append failed: ${error.message}`);
      const stored = await this.get(record.key);
      if (!stored || canonical(stored) !== text) throw new Error(`Readback mismatch for ${record.key}`);
      appended++;
    }
    return { appended, unchanged, databaseBytesBefore: databaseBytes };
  }
}
