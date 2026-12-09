import { supabaseAdmin } from "../integrations/supabase/client.server";
import type { Json } from "../integrations/supabase/types";
import { chunks } from "../market-data/gaps";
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

  async list(selected: SportsCategory): Promise<StoredRecord[]> {
    const output: StoredRecord[] = [];
    const pageSize = 1000;
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await this.db.from(SPORTS_CATEGORIES[selected])
        .select("id,record_key,schema_version,payload").order("record_key").range(from, from + pageSize - 1);
      if (error) throw new Error(`Sports history list failed: ${error.message}`);
      output.push(...data as StoredRecord[]);
      if (data.length < pageSize) return output;
    }
  }

  /** One capacity check per replay batch; exact retries are verified and never rewrite history. */
  async appendBatch(records: Array<{ category: SportsCategory; key: string; payload: Snapshot; schemaVersion?: number }>, budgetBytes: number) {
    for (const record of records) {
      const version = record.schemaVersion ?? 1;
      if (!record.key.trim() || !Number.isInteger(version) || version < 1) throw new Error("Record key and positive schema version required");
      canonical(record.payload);
    }
    const report = await this.report();
    if (storageCapacity(report.database_bytes, budgetBytes).paused) throw new Error("Sports research paused: storage budget reached; no data was deleted");
    const estimatedBytes = records.reduce((total, record) => total + new TextEncoder().encode(canonical(record.payload)).length + 512, 0);
    if (report.database_bytes + estimatedBytes > budgetBytes) throw new Error(`Sports research paused: conservative write estimate ${estimatedBytes} bytes would exceed the storage budget; no data was deleted`);
    let appended = 0, unchanged = 0;
    const storedRecords: StoredRecord[] = [];
    const insertOne = async (record: { category: SportsCategory; key: string; payload: Snapshot; schemaVersion?: number }) => {
      const schemaVersion = record.schemaVersion ?? 1;
      const table = SPORTS_CATEGORIES[record.category];
      const { data, error } = await this.db.from(table).insert({
        record_key: record.key, schema_version: schemaVersion, payload: record.payload as NonNullable<Json>,
      }).select("id,record_key,schema_version,payload").single();
      if (!error) {
        storedRecords.push(data as StoredRecord);
        appended++;
        return;
      }
      if (error.code !== "23505") throw new Error(`Sports append failed: ${error.message}`);
      const existing = await this.get(record.category, record.key);
      if (!existing) throw new Error("Could not verify Sports retry");
      assertSameRecord(existing, record.payload, schemaVersion);
      storedRecords.push(existing);
      unchanged++;
    };
    for (const selected of Object.keys(SPORTS_CATEGORIES) as SportsCategory[]) {
      const selectedRecords = records.filter((record) => record.category === selected);
      for (const batch of chunks(selectedRecords, 500)) {
        const { data, error } = await this.db.from(SPORTS_CATEGORIES[selected]).insert(batch.map((record) => ({
          record_key: record.key, schema_version: record.schemaVersion ?? 1, payload: record.payload as NonNullable<Json>,
        }))).select("id,record_key,schema_version,payload");
        if (!error) {
          storedRecords.push(...data as StoredRecord[]);
          appended += data.length;
          continue;
        }
        if (error.code !== "23505") throw new Error(`Sports append failed: ${error.message}`);
        for (const record of batch) await insertOne(record);
      }
    }
    return { appended, unchanged, records: storedRecords };
  }

  /** Append-only library API. Decimal scores/P&L must be passed as strings, not JS floats. */
  async append(selected: SportsCategory, recordKey: string, payload: Snapshot, budgetBytes: number, schemaVersion = 1): Promise<StoredRecord> {
    const result = await this.appendBatch([{ category: selected, key: recordKey, payload, schemaVersion }], budgetBytes);
    const stored = result.records[0];
    if (!stored) throw new Error("Sports append returned no record");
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