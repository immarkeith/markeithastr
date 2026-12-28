import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import type { CorporateAction, PriceFeed } from "./alpaca.js";
import { addUtcDays } from "./calendar.js";
import type { OwnerDrive } from "./drive-client.js";
import { buildCorporateActions, buildRawDaily, checkCsv, storeVerified, type Drive, type ManifestStore, type RawDailyClient } from "./raw-history.js";

export interface RecentRawReport {
  files: Array<{ key: string; action: "saved" | "current" | "would-save" | "empty"; rows: number; stocks: number; firstDate: string; lastDate: string; missingSessions: string[]; megabytes: number }>;
  actions: { action: "saved" | "current" | "would-save" | "waiting"; start: string | null; end: string | null; counts: Record<string, number> };
  waiting: PriceFeed[];
}
/**
 * Keeps the raw daily history current after each close, without rebuilding a year. The sessions after a feed's last yearly file
 * go into one small file per month, rebuilt from the provider with every session of that month so far. Order matters: the new
 * file is uploaded, read back and matched, then the index points to it, and only then is the shorter file it replaces removed.
 * An interruption at any point leaves the index on a complete, verified file.
 */
export async function updateRecentRaw(o: {
  client: RawDailyClient & { getCorporateActions(start: string, end: string): Promise<CorporateAction[]> };
  manifest: ManifestStore; drive: (Drive & Pick<OwnerDrive, "remove">) | null; write: boolean; feeds: PriceFeed[];
  /** Completed trading sessions from the exchange calendar, covering everything since the yearly files end. */
  sessions: string[]; tickers: string[]; workDir: string; log?: (line: string) => void;
}): Promise<RecentRawReport> {
  const live = o.write && o.drive !== null, manifest = await o.manifest.load(), sessions = [...new Set(o.sessions)].sort(), latest = sessions.at(-1);
  if (!latest) throw new Error("No completed trading session to add");
  const report: RecentRawReport = { files: [], actions: { action: "waiting", start: null, end: null, counts: {} }, waiting: [] };
  await mkdir(o.workDir, { recursive: true });
  for (const feed of o.feeds) {
    const through = Object.values(manifest.daily).filter((e) => e.feed === feed).map((e) => e.rangeEnd).sort().at(-1);
    // Without the yearly files there is nothing to continue; they are built by the historical recovery, started by hand.
    if (!through) { report.waiting.push(feed); continue; }
    const months = new Map<string, string[]>();
    for (const s of sessions) if (s > through) months.set(s.slice(0, 7), [...(months.get(s.slice(0, 7)) ?? []), s]);
    if (sessions[0]! > through) throw new Error(`The trading calendar given starts ${sessions[0]}, after the raw ${feed} history ends (${through}); a gap would be hidden`);
    for (const [month, expected] of months) {
      const key = `${feed}-${month}`, old = manifest.recent?.[key];
      if (old && old.rangeStart === expected[0] && old.rangeEnd === expected.at(-1) && !old.missingSessions.length) {
        report.files.push({ key, action: "current", rows: old.rows, stocks: old.stocks, firstDate: old.firstDate, lastDate: old.lastDate, missingSessions: old.missingSessions, megabytes: old.zipBytes / 1e6 }); continue;
      }
      const dir = join(o.workDir, `recent-${key}`);
      const built = await buildRawDaily({ client: o.client, feed, year: month, sessions: expected, tickers: o.tickers, dir, concurrency: 4, batchSize: 1000 });
      const summary = { key, rows: built.rows, stocks: built.stocks, firstDate: built.firstDate, lastDate: built.lastDate, missingSessions: built.missingSessions, megabytes: built.zipBytes / 1e6 };
      // A finished session with no bar at all means the provider is not ready: the previous file stays and the next run tries again.
      if (built.missingSessions.length) throw new Error(`Raw daily ${key}: the provider returned no bar for any stock on ${built.missingSessions.join(", ")}; the existing file was kept`);
      if (!live) { report.files.push({ ...summary, action: "would-save" }); await rm(dir, { recursive: true, force: true }); continue; }
      const saved = await storeVerified(o.drive!, built.zipPath, built.fileName, built.zipSha256, (path) => checkCsv(path, built.csvName, built.csvSha256));
      manifest.recent = { ...manifest.recent, [key]: { fileId: saved.fileId, fileName: built.fileName, zipSha256: saved.zipSha256, zipBytes: built.zipBytes, verifiedAt: new Date().toISOString(), feed, year: month, csvName: built.csvName,
        csvSha256: built.csvSha256, rows: built.rows, stocks: built.stocks, firstDate: built.firstDate, lastDate: built.lastDate, rangeStart: expected[0]!, rangeEnd: expected.at(-1)!, sessionsExpected: expected.length,
        missingSessions: [], stocksRequested: built.stocksRequested, stocksWithoutBars: built.stocksWithoutBars } };
      await o.manifest.save(manifest);
      if (old && old.fileId !== saved.fileId && old.rangeStart >= expected[0]! && old.rangeEnd <= expected.at(-1)!) await o.drive!.remove(old.fileId);
      report.files.push({ ...summary, action: "saved" });
      o.log?.(`${key}: ${built.rows} raw daily bars, ${built.stocks} stocks, through ${built.lastDate}`);
      await rm(dir, { recursive: true, force: true });
    }
  }
  const base = manifest.corporateActions;
  if (base) {
    const start = addUtcDays(base.end, 1), old = manifest.recentActions;
    if (start > latest || (old && old.start === start && old.end === latest)) report.actions = { action: "current", start: old?.start ?? null, end: old?.end ?? base.end, counts: old?.counts ?? {} };
    else {
      const dir = join(o.workDir, "recent-actions");
      await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true });
      const built = await buildCorporateActions({ client: o.client, start, end: latest, dir });
      report.actions = { action: live ? "saved" : "would-save", start, end: latest, counts: built.counts };
      if (live) {
        const saved = await storeVerified(o.drive!, built.zipPath, built.fileName, built.zipSha256, async () => {});
        manifest.recentActions = { fileId: saved.fileId, fileName: built.fileName, zipSha256: saved.zipSha256, zipBytes: built.zipBytes, verifiedAt: new Date().toISOString(), start, end: latest, counts: built.counts };
        await o.manifest.save(manifest);
        if (old && old.fileId !== saved.fileId && old.start >= start) await o.drive!.remove(old.fileId);
      }
      await rm(dir, { recursive: true, force: true });
    }
  }
  return report;
}
