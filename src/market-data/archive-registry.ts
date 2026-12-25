import { readFile } from "node:fs/promises";
import { assertDateString } from "./calendar.js";
/**
 * How a file's prices were adjusted. "raw" is what traded, untouched. "mixed_legacy" is the owner's original 2020–2026 file and
 * ASTR's continuation of it: some stocks there are split- and dividend-adjusted and others are not, so it is one dataset of its own.
 */
export type PriceBasis = "raw" | "mixed_legacy";
export interface ArchiveSpec {
  priceBasis: PriceBasis;
  /** Which price feed a raw file came from; raw files from different feeds are different datasets. */
  feed?: "iex" | "sip";
  id: string; driveFileId: string; zipSha256: string; csvName: string; csvSha256: string;
  rowCount: number; tickerCount: number; firstDate: string; lastDate: string;
}
export function validateRegistry(value: unknown): ArchiveSpec[] {
  if (!Array.isArray(value) || !value.length) throw new Error("A verified archive registry is required");
  const ids = new Set<string>();
  return value.map((item: unknown) => {
    if (!item || typeof item !== "object") throw new Error("Invalid archive registration");
    const r = item as Record<string, unknown>;
    for (const name of ["id", "driveFileId", "zipSha256", "csvName", "csvSha256", "firstDate", "lastDate"]) {
      if (typeof r[name] !== "string") throw new Error(`Missing archive ${name}`);
    }
    const spec = item as ArchiveSpec;
    if (spec.priceBasis !== "raw" && spec.priceBasis !== "mixed_legacy") throw new Error("Each archive registration must state its price basis (raw or mixed_legacy)");
    if (spec.feed !== undefined && spec.feed !== "iex" && spec.feed !== "sip") throw new Error("Invalid archive price feed");
    if (!/^[\w-]+$/.test(spec.id) || ids.has(spec.id) || !/^[\w-]+$/.test(spec.driveFileId) ||
        !/^[a-f0-9]{64}$/.test(spec.zipSha256) || !/^[a-f0-9]{64}$/.test(spec.csvSha256) ||
        !/^[\w.-]+\.csv$/.test(spec.csvName) || !Number.isSafeInteger(spec.rowCount) || spec.rowCount <= 0 ||
        !Number.isSafeInteger(spec.tickerCount) || spec.tickerCount <= 0) throw new Error("Invalid or duplicate archive registration");
    assertDateString(spec.firstDate); assertDateString(spec.lastDate);
    if (spec.firstDate > spec.lastDate) throw new Error("Archive date range is reversed");
    ids.add(spec.id); return spec;
  });
}
/** One history is one price basis and one feed. Combining two would silently corrupt returns, so it is refused outright. */
export function assertOneBasis(specs: Array<Pick<ArchiveSpec, "id" | "priceBasis" | "feed">>): PriceBasis {
  const first = specs[0];
  if (!first) throw new Error("Historical archives are required");
  for (const spec of specs) if (spec.priceBasis !== first.priceBasis || (spec.feed ?? "") !== (first.feed ?? "")) {
    throw new Error(`Incompatible price histories cannot be combined: ${first.id} is ${first.priceBasis}${first.feed ? `/${first.feed}` : ""}, ${spec.id} is ${spec.priceBasis}${spec.feed ? `/${spec.feed}` : ""}`);
  }
  return first.priceBasis;
}
export async function loadArchiveRegistry(path = process.env["ASTR_ARCHIVES_FILE"] ?? "data/market-data/archives.json"): Promise<ArchiveSpec[]> {
  const specs = validateRegistry(JSON.parse(await readFile(path, "utf8")));
  assertOneBasis(specs);
  return specs;
}
