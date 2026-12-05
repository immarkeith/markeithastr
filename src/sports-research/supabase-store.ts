import { supabaseAdmin } from "../integrations/supabase/client.server";
import type { Json } from "../integrations/supabase/types";
import {
  SPORTS_CATEGORIES, assertSameRecord, canonical, cleanupSelection, storageCapacity,
  type SportsCategory, type Snapshot, type StoredRecord, type StorageReport,
} from "./storage";

export class SportsResearchStore {
  constructor(private readonly db: typeof supabaseAdmin = supabaseAdmin) {}

  async get(selected: SportsCategory, recordKey: string): Promise<StoredRecord | null> {
    const { data, error } = await this.db.from(SPORTS_CATEGORIES[selected])
      .select("id,record_key,schema_version,payload").eq("record_key", recordKey).maybeSingle();
    if (error) throw new Error(`Sports history read failed: ${error.message}`);
    return data as StoredRecord | null;
  }

  async report(): Promise<StorageReport> {
    const { data, error } = await this.db.rpc("sports_storage_report");
    if (error) throw new Error(`Sports storage report failed: ${error.message}`);
    return data as unknown as StorageReport;
  }

  /** Append-only library API. Decimal scores/P&L must be passed as strings, not JS floats. */
  async append(selected: SportsCategory, recordKey: string, payload: Snapshot, budgetBytes: number, schemaVersion = 1): Promise<StoredRecord> {
    if (!recordKey.trim() || !Number.isInteger(schemaVersion) || schemaVersion < 1) throw new Error("Record key and positive schema version required");
    canonical(payload);
    const report = await this.report();
    if (storageCapacity(report.database_bytes, budgetBytes).paused) throw new Error("Sports research paused: storage budget reached; no data was deleted");
    const table = SPORTS_CATEGORIES[selected];
    const { data, error } = await this.db.from(table).insert({
      record_key: recordKey, schema_version: schemaVersion, payload: payload as NonNullable<Json>,
    }).select("id,record_key,schema_version,payload").single();
    if (!error) return data as StoredRecord;
    if (error.code !== "23505") throw new Error(`Sports append failed: ${error.message}`);
    const existing = await this.db.from(table).select("id,record_key,schema_version,payload").eq("record_key", recordKey).single();
    if (existing.error) throw new Error(`Could not verify Sports retry: ${existing.error.message}`);
    const stored = existing.data as StoredRecord;
    assertSameRecord(stored, payload, schemaVersion);
    return stored;
  }

  async cleanup(value: string, keys: string[], reason: string, confirmation?: string) {
    const selection = cleanupSelection(value, keys, reason);
    const table = SPORTS_CATEGORIES[selection.category];
    if (confirmation === undefined) {
      const { data, error } = await this.db.from(table).select("record_key").in("record_key", selection.keys);
      if (error) throw new Error(`Cleanup preview failed: ${error.message}`);
      return { executed: false, category: selection.category, matchingKeys: data.map((row) => row.record_key) };
    }
    if (confirmation !== selection.category) throw new Error("Confirmation must match the selected category exactly");
    const { data, error } = await this.db.rpc("sports_cleanup_records", {
      p_category: table, p_keys: selection.keys, p_reason: selection.reason,
    });
    if (error) throw new Error(`Sports cleanup failed: ${error.message}`);
    return { executed: true, category: selection.category, deleted: data };
  }

  async verify(): Promise<Json> {
    const access = await this.db.rpc("sports_storage_access_check");
    if (access.error) throw new Error(`Sports privacy verification failed: ${access.error.message}`);
    if (access.data !== true) throw new Error("Sports storage privacy or operation permissions were widened");
    const { data, error } = await this.db.rpc("sports_verify_storage");
    if (error) throw new Error(`Sports storage verification failed: ${error.message}`);
    return data;
  }
}