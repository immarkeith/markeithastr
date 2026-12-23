import { readFile } from "node:fs/promises";
import { assertDateString } from "./calendar.js";
export interface ArchiveSpec {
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
    if (!/^[\w-]+$/.test(spec.id) || ids.has(spec.id) || !/^[\w-]+$/.test(spec.driveFileId) ||
        !/^[a-f0-9]{64}$/.test(spec.zipSha256) || !/^[a-f0-9]{64}$/.test(spec.csvSha256) ||
        !/^[\w.-]+\.csv$/.test(spec.csvName) || !Number.isSafeInteger(spec.rowCount) || spec.rowCount <= 0 ||
        !Number.isSafeInteger(spec.tickerCount) || spec.tickerCount <= 0) throw new Error("Invalid or duplicate archive registration");
    assertDateString(spec.firstDate); assertDateString(spec.lastDate);
    if (spec.firstDate > spec.lastDate) throw new Error("Archive date range is reversed");
    ids.add(spec.id); return spec;
  });
}
export async function loadArchiveRegistry(path = process.env["ASTR_ARCHIVES_FILE"] ?? "data/market-data/archives.json"): Promise<ArchiveSpec[]> {
  return validateRegistry(JSON.parse(await readFile(path, "utf8")));
}
