/** Storage only: no data providers, broker clients, formula math, or live-table paths. */
export const SPORTS_CATEGORIES = {
  formulas: "sports_formulas",
  scores: "sports_formula_scores",
  rankings: "sports_formula_rankings",
  pnl: "sports_daily_pnl",
  holdings: "sports_holdings",
  evaluations: "sports_stock_evaluations",
  components: "sports_score_components",
  runs: "sports_test_runs",
  entities: "sports_entities",
  relationships: "sports_relationships",
  events: "sports_events",
  sourceRuns: "sports_source_runs",
  sourceEvidence: "sports_source_evidence",
  universe: "sports_universe_history",
} as const;

export type SportsCategory = keyof typeof SPORTS_CATEGORIES;
export type RemovableCategory = Exclude<SportsCategory, "pnl">;
export type SnapshotValue = string | number | boolean | null | SnapshotValue[] | Snapshot;
export interface Snapshot { [key: string]: SnapshotValue }
export interface StoredRecord {
  id: string;
  record_key: string;
  schema_version: number;
  payload: Snapshot;
}
export interface StorageReport {
  database_bytes: number;
  automatic_pruning: false;
  categories: { category: string; row_count: number; total_bytes: number }[];
}

export function category(value: string | undefined): SportsCategory {
  if (!value || !Object.hasOwn(SPORTS_CATEGORIES, value)) throw new Error("Select an explicit Sports category");
  return value as SportsCategory;
}

export function cleanupSelection(value: string | undefined, keys: string[], reason: string | undefined) {
  const selected = category(value);
  if (selected === "pnl") throw new Error("Historical P&L cannot be deleted");
  if (keys.length < 1 || keys.length > 1000 || keys.some((key) => !key.trim())) {
    throw new Error("Select 1 to 1000 explicit record keys; whole-category deletion is not allowed");
  }
  if (!reason?.trim()) throw new Error("Cleanup requires a reason");
  return { category: selected, keys: [...new Set(keys)], reason };
}

export function storageCapacity(databaseBytes: number, budgetBytes: number) {
  if (!Number.isSafeInteger(databaseBytes) || databaseBytes < 0 || !Number.isSafeInteger(budgetBytes) || budgetBytes <= 0) {
    throw new Error("Storage measurements and budget must be positive byte counts");
  }
  return { paused: databaseBytes >= budgetBytes, remainingBytes: Math.max(0, budgetBytes - databaseBytes) };
}

/** Canonical comparison catches changed-input retries instead of silently overwriting evidence. */
export function canonical(value: SnapshotValue): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => {
      const item = value[key];
      if (item === undefined) throw new Error("Snapshots cannot contain undefined");
      return `${JSON.stringify(key)}:${canonical(item)}`;
    }).join(",")}}`;
  }
  if (typeof value === "number" && !Number.isFinite(value)) throw new Error("Snapshots cannot contain non-finite numbers");
  return JSON.stringify(value);
}

export function assertSameRecord(stored: StoredRecord, payload: Snapshot, schemaVersion: number): void {
  if (stored.schema_version !== schemaVersion || canonical(stored.payload) !== canonical(payload)) {
    throw new Error("Record key already exists with different evidence; use a new revision key");
  }
}