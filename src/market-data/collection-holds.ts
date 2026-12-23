import { readFile } from "node:fs/promises";
import { assertDateString } from "./calendar.js";

/** Sessions the owner has not yet approved for collection. Automatic runs skip them; an explicit --start/--end run is the approval. */
export interface CollectionHold { start: string; end: string; reason: string }

export function validateHolds(value: unknown): CollectionHold[] {
  if (!Array.isArray(value)) throw new Error("Collection holds must be a list");
  return value.map((item: unknown) => {
    const hold = item as Partial<CollectionHold> | null;
    if (!hold || typeof hold.start !== "string" || typeof hold.end !== "string" || typeof hold.reason !== "string" || !hold.reason.trim()) {
      throw new Error("Each collection hold needs start, end and a reason");
    }
    assertDateString(hold.start, "hold start"); assertDateString(hold.end, "hold end");
    if (hold.start > hold.end) throw new Error("Collection hold range is reversed");
    return { start: hold.start, end: hold.end, reason: hold.reason };
  });
}

export function isHeld(date: string, holds: CollectionHold[]): boolean {
  return holds.some((hold) => date >= hold.start && date <= hold.end);
}

/** Fails closed: an unreadable hold file stops collection rather than silently pulling unapproved sessions. */
export async function loadCollectionHolds(path = process.env["ASTR_COLLECTION_HOLDS_FILE"] ?? "data/market-data/collection-holds.json"): Promise<CollectionHold[]> {
  return validateHolds(JSON.parse(await readFile(path, "utf8")));
}
