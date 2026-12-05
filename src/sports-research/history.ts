import { RELATIONSHIP_TYPES, isCalendarDate as date, validateTransition, type TickerTransition } from "../research/entity-history";
import { canonical, assertSameRecord, type Snapshot, type SportsCategory, type StoredRecord } from "./storage";

export interface HistoricalFact {
  category: "entities" | "relationships" | "events" | "universe";
  record_key: string;
  payload: Snapshot;
}
export interface HistoricalSource {
  key: string;
  url: string;
  excerpt: string;
  published_at: string | null;
  retrieval: "official_page" | "official_pdf" | "search_excerpt";
}
export interface HistoryBundle {
  schema_version: 1;
  key: string;
  sources: HistoricalSource[];
  facts: HistoricalFact[];
}
export interface HistoryWriter {
  get(category: SportsCategory, key: string): Promise<StoredRecord | null>;
  append(category: SportsCategory, key: string, payload: Snapshot, budget: number): Promise<unknown>;
}

const categories = new Set(["entities", "relationships", "events", "universe"]);
const relationshipTypes: ReadonlySet<string> = new Set(RELATIONSHIP_TYPES);
function timestamp(value: unknown): value is string {
  return typeof value === "string" && /(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value));
}

/** Validate the entire bundle before the first write. Unknown availability is never backdated. */
export function validateHistory(bundle: HistoryBundle): void {
  if (bundle.schema_version !== 1 || !bundle.key?.trim() || !Array.isArray(bundle.sources) || !Array.isArray(bundle.facts)) throw new Error("Invalid history bundle");
  const sources = new Set<string>();
  for (const source of bundle.sources) {
    if (!source.key?.trim() || sources.has(source.key) || !source.excerpt?.trim() || new URL(source.url).protocol !== "https:" || !["official_page", "official_pdf", "search_excerpt"].includes(source.retrieval) || (source.published_at !== null && !timestamp(source.published_at))) throw new Error("Invalid or duplicate cited source");
    sources.add(source.key);
  }
  const keys = new Set<string>();
  for (const fact of bundle.facts) {
    const key = `${fact.category}:${fact.record_key}`;
    if (!categories.has(fact.category) || !fact.record_key?.trim() || keys.has(key)) throw new Error("Invalid or duplicate fact key");
    keys.add(key);
    canonical(fact.payload);
    if (typeof fact.payload["source_key"] !== "string" || !sources.has(fact.payload["source_key"])) throw new Error("Every fact requires a cited source");
    if (fact.category === "entities" && fact.payload["entity_type"] === "ticker_transition") {
      validateTransition(fact.payload as unknown as TickerTransition);
    }
    if (fact.category === "events") {
      if (!date(fact.payload["occurred_date"]) || typeof fact.payload["name"] !== "string" || fact.payload["event_type"] !== "milestone") throw new Error("Milestone requires an authentic date and name");
      // A date-only source is not evidence of a midnight event or an announcement time.
      if (fact.payload["occurred_at"] !== null && !timestamp(fact.payload["occurred_at"])) throw new Error("Invalid event timestamp");
    }
    if (fact.category === "relationships") {
      const type = fact.payload["relationship_type"];
      if (typeof type !== "string" || !relationshipTypes.has(type) || typeof fact.payload["from_entity"] !== "string" || typeof fact.payload["to_entity"] !== "string") throw new Error("Explicit ownership or commercial relationship type required");
      const start = fact.payload["valid_from"], end = fact.payload["valid_to"];
      if (!date(start) || (end !== null && (!date(end) || end <= start))) throw new Error("Relationship requires a valid half-open validity interval");
      if (typeof fact.payload["scope"] !== "string" || !fact.payload["scope"].trim()) throw new Error("Relationship scope required; rights cannot imply every event");
    }
    if (fact.payload["available_at"] !== null && !timestamp(fact.payload["available_at"])) throw new Error("Fact availability must be explicit or unknown");
  }
}

/** Retrospective reconstruction and observed discovery are separate eligibility modes. */
export function availableAsOf(payload: Snapshot, decisionAt: string, mode: "retrospective" | "prospective"): boolean {
  if (!timestamp(decisionAt)) throw new Error("Decision timestamp required");
  const available = payload["available_at"], seen = payload["first_seen_at"];
  if (!timestamp(available) || !timestamp(seen)) return false;
  const cutoff = Date.parse(decisionAt);
  return Date.parse(available) <= cutoff && (mode === "retrospective" || Date.parse(seen) <= cutoff);
}

/** Stable reviewed snapshots retain their original first_seen_at across exact retries. */
export async function importHistory(bundle: HistoryBundle, writer: HistoryWriter, budget: number, firstSeenAt: string) {
  validateHistory(bundle);
  if (!timestamp(firstSeenAt)) throw new Error("First-seen timestamp required");
  const records = [
    ...bundle.sources.map((source) => ({ category: "sourceEvidence" as const, key: source.key, payload: { ...source } as Snapshot })),
    ...bundle.facts.map((fact) => ({ category: fact.category, key: fact.record_key, payload: { ...fact.payload, reconstruction: "retrospective", bundle_key: bundle.key } as Snapshot })),
  ];
  let appended = 0, unchanged = 0;
  // Preflight all collisions before writing any source/fact. A failed partial write is safely resumable.
  const pending: typeof records = [];
  for (const record of records) {
    const existing = await writer.get(record.category, record.key);
    const payload = { ...record.payload, first_seen_at: existing?.payload["first_seen_at"] ?? firstSeenAt };
    if (existing) { assertSameRecord(existing, payload, 1); unchanged++; }
    else pending.push({ ...record, payload });
  }
  for (const record of pending) {
    await writer.append(record.category, record.key, record.payload, budget); appended++;
  }
  return { bundle: bundle.key, sources: bundle.sources.length, facts: bundle.facts.length, appended, unchanged, pnl_created: 0 };
}