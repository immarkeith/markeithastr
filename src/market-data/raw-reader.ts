import { copyFile, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import type { PriceFeed } from "./alpaca.js";
import { extractCsv, retrieveArchives } from "./archive-client.js";
import type { OwnerDrive } from "./drive-client.js";
import { UnifiedHistory } from "./history.js";
import { ACTIONS_ENTRY, driveManifest, rawArchiveSpecs, rawZip, type RawManifest } from "./raw-history.js";

export interface RawHistory { history: UnifiedHistory; feed: PriceFeed; /** Corporate-action lines, one JSON record each. */ actions: string; actionsThrough: string | null; through: string }
/** The raw daily history of one feed, from its verified Drive files only, with the corporate actions recorded beside it. */
export async function openRawHistory(o: { feed: PriceFeed; drive: Pick<OwnerDrive, "find" | "upload" | "update" | "download"> | null; cacheDir: string; /** A local index and files, for measurement runs without Drive. */ local?: RawManifest }): Promise<RawHistory> {
  const manifest = o.local ?? (o.drive ? await driveManifest(o.drive, join(o.cacheDir, "index")).load() : null);
  if (!manifest) throw new Error("The raw price history is only in the owner's Google Drive, and Drive sign-in is not configured");
  const specs = rawArchiveSpecs(manifest, o.feed);
  if (!specs.length) throw new Error(`No raw ${o.feed} daily history has been built yet`);
  const entries = Object.values({ ...manifest.daily, ...manifest.recent }), archives = [];
  for (const spec of specs) archives.push(...await retrieveArchives([spec], { cacheDir: o.cacheDir, download: async (id, to) => {
    if (o.drive) return o.drive.download(id, to);
    // Local files all carry the ID "local", so the file is found through the entry with this fingerprint.
    const entry = entries.find((e) => e.zipSha256 === spec.zipSha256);
    if (!entry) throw new Error(`${spec.id} is not in the local index`);
    await copyFile(join(o.cacheDir, entry.fileName), to);
  } }));
  let actions = "", actionsThrough: string | null = null;
  for (const entry of [manifest.corporateActions, manifest.recentActions]) {
    if (!entry) continue;
    const zip = await rawZip(entry, o.cacheDir, o.drive), out = `${zip}.jsonl`;
    await rm(out, { force: true });
    await extractCsv(zip, out, ACTIONS_ENTRY);
    actions += await readFile(out, "utf8"); actionsThrough = entry.end;
    await rm(out, { force: true });
  }
  if (!actions) throw new Error("The corporate-action records are missing; raw prices are not used for research without them");
  return { history: new UnifiedHistory(archives), feed: o.feed, actions, actionsThrough, through: specs.at(-1)!.lastDate };
}
