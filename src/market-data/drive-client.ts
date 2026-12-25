import { createHash, randomBytes } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { DriveStore } from "./intraday-archive.js";

const API = "https://www.googleapis.com/drive/v3", UPLOAD = "https://www.googleapis.com/upload/drive/v3/files", TOKEN = "https://oauth2.googleapis.com/token";
export const ARCHIVE_FOLDER_NAME = "ASTR 15-minute archive";
export const FULL_DRIVE_SCOPE = "https://www.googleapis.com/auth/drive", APP_FILES_SCOPE = "https://www.googleapis.com/auth/drive.file";
const FOLDER_TYPE = "application/vnd.google-apps.folder", MAX_BYTES = 256 * 1024 * 1024, TRANSFER_MS = 15 * 60_000;

export interface DriveFileInfo { name: string; isFolder: boolean; bytes: number | null; trashed: boolean; canDownload: boolean; canEdit: boolean; canAddChildren: boolean }
/** The owner's Drive as ASTR uses it. A file is replaced in place only by `update`, and only by callers that verify the result. */
export interface OwnerDrive extends DriveStore {
  /** Replaces the content of an existing file; its ID and name stay the same and Drive keeps the previous revision. */
  update(id: string, path: string): Promise<void>;
  remove(id: string): Promise<void>;
  /** Null when the file does not exist or this sign-in is not allowed to see it. */
  info(id: string): Promise<DriveFileInfo | null>;
  /** Permissions Google granted to this sign-in. */
  scopes(): Promise<string[]>;
  /** Free bytes left in the owner's Drive, or null when Google does not report a limit. */
  freeBytes(): Promise<number | null>;
}

/**
 * The owner's own Google Drive, signed in with the owner's OAuth client and refresh token only (no service account, gateway or
 * third-party runtime). The short-lived access token is refreshed on demand and kept in memory; nothing is logged or stored.
 * Returns null when the three sign-in values are not all present.
 */
export function driveFromEnv(env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch): OwnerDrive | null {
  const clientId = env["GDRIVE_CLIENT_ID"], clientSecret = env["GDRIVE_CLIENT_SECRET"], refresh = env["GDRIVE_REFRESH_TOKEN"];
  if (!clientId || !clientSecret || !refresh) return null;
  let folder = env["GDRIVE_FOLDER_ID"] || null;
  let cached: { value: string; expires: number } | null = null;
  // Google's error text never contains the credentials that were sent; it is still cut short before it reaches a log.
  const fail = async (what: string, response: Response) => new Error(`Google Drive ${what} failed (${response.status}): ${(await response.text()).replace(/\s+/g, " ").slice(0, 200)}`);
  async function token(): Promise<string> {
    if (cached && cached.expires > Date.now() + 60_000) return cached.value;
    const body = new URLSearchParams({ client_id: clientId!, client_secret: clientSecret!, refresh_token: refresh!, grant_type: "refresh_token" });
    const response = await fetchImpl(TOKEN, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, signal: AbortSignal.timeout(30_000) });
    if (!response.ok) {
      const text = await response.text();
      if (text.includes("invalid_grant")) throw new Error("Google sign-in was refused: the refresh token has expired or was revoked. Tokens issued while the Google consent screen is in Testing expire after 7 days; publish it and create a new token.");
      throw new Error(`Google Drive sign-in failed (${response.status}): ${text.replace(/\s+/g, " ").slice(0, 200)}`);
    }
    const json = await response.json() as { access_token?: string; expires_in?: number };
    if (!json.access_token) throw new Error("Google Drive sign-in returned no access token");
    cached = { value: json.access_token, expires: Date.now() + (json.expires_in ?? 3000) * 1000 };
    return cached.value;
  }
  const call = async (url: string, init: RequestInit = {}, timeout = 120_000) => fetchImpl(url, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${await token()}` }, signal: AbortSignal.timeout(timeout) });
  const list = async (q: string): Promise<string | null> => {
    const response = await call(`${API}/files?${new URLSearchParams({ q, fields: "files(id)", pageSize: "2", supportsAllDrives: "true", includeItemsFromAllDrives: "true" })}`);
    if (!response.ok) throw await fail("lookup", response);
    return ((await response.json()) as { files?: Array<{ id: string }> }).files?.[0]?.id ?? null;
  };
  async function folderId(): Promise<string> {
    if (folder) return folder;
    folder = await list(`mimeType='${FOLDER_TYPE}' and name='${ARCHIVE_FOLDER_NAME}' and trashed=false`);
    if (folder) return folder;
    const response = await call(`${API}/files?fields=id`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: ARCHIVE_FOLDER_NAME, mimeType: FOLDER_TYPE }) });
    if (!response.ok) throw await fail("folder creation", response);
    return folder = ((await response.json()) as { id: string }).id;
  }
  const safe = (name: string) => { if (!/^[\w.-]+$/.test(name)) throw new Error("Unsafe archive file name"); return name; };
  const safeId = (id: string) => { if (!/^[\w-]+$/.test(id)) throw new Error("Unsafe Drive file ID"); return id; };
  /** Resumable upload: one request opens the session, one sends the bytes. */
  async function send(method: "POST" | "PATCH", url: string, metadata: object, path: string): Promise<string> {
    const start = await call(url, { method, headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "application/zip" }, body: JSON.stringify(metadata) });
    const session = start.headers.get("location");
    if (!start.ok || !session) throw await fail("upload start", start);
    const sent = await call(session, { method: "PUT", headers: { "Content-Type": "application/zip" }, body: await readFile(path) }, TRANSFER_MS);
    if (!sent.ok) throw await fail("upload", sent);
    const id = ((await sent.json()) as { id?: string }).id;
    if (!id) throw new Error("Google Drive upload returned no file ID");
    return id;
  }
  return {
    async find(name) { return list(`name='${safe(name)}' and '${await folderId()}' in parents and trashed=false`); },
    async upload(name, path) { return send("POST", `${UPLOAD}?uploadType=resumable&supportsAllDrives=true&fields=id`, { name: safe(name), parents: [await folderId()] }, path); },
    async update(id, path) { await send("PATCH", `${UPLOAD}/${safeId(id)}?uploadType=resumable&supportsAllDrives=true&fields=id`, {}, path); },
    async remove(id) {
      const response = await call(`${API}/files/${safeId(id)}?supportsAllDrives=true`, { method: "DELETE" });
      if (!response.ok && response.status !== 404) throw await fail("delete", response);
    },
    async download(id, to) {
      const response = await call(`${API}/files/${safeId(id)}?alt=media&supportsAllDrives=true`, {}, TRANSFER_MS);
      if (!response.ok || !response.body) throw await fail("download", response);
      let bytes = 0;
      const limit = new Transform({ transform(chunk: Buffer, _e, done) { bytes += chunk.length; done(bytes > MAX_BYTES ? new Error("Archive exceeds safe byte limit") : null, chunk); } });
      await pipeline(Readable.fromWeb(response.body as import("node:stream/web").ReadableStream), limit, createWriteStream(to, { flags: "wx" }));
    },
    async info(id) {
      const response = await call(`${API}/files/${safeId(id)}?${new URLSearchParams({ fields: "name,mimeType,size,trashed,capabilities(canDownload,canEdit,canAddChildren)", supportsAllDrives: "true" })}`);
      if (response.status === 404) return null;
      if (!response.ok) throw await fail("file check", response);
      const f = await response.json() as { name?: string; mimeType?: string; size?: string; trashed?: boolean; capabilities?: { canDownload?: boolean; canEdit?: boolean; canAddChildren?: boolean } };
      return { name: f.name ?? "", isFolder: f.mimeType === FOLDER_TYPE, bytes: f.size ? Number(f.size) : null, trashed: Boolean(f.trashed),
        canDownload: Boolean(f.capabilities?.canDownload), canEdit: Boolean(f.capabilities?.canEdit), canAddChildren: Boolean(f.capabilities?.canAddChildren) };
    },
    async scopes() {
      // The access token goes to Google's own token endpoint in the request body, never into a URL or a log.
      const response = await fetchImpl("https://oauth2.googleapis.com/tokeninfo", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ access_token: await token() }), signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw await fail("permission check", response);
      return ((await response.json()) as { scope?: string }).scope?.split(" ").filter(Boolean) ?? [];
    },
    async freeBytes() {
      const response = await call(`${API}/about?fields=storageQuota(limit,usage)`);
      if (!response.ok) throw await fail("storage check", response);
      const q = ((await response.json()) as { storageQuota?: { limit?: string; usage?: string } }).storageQuota;
      return q?.limit ? Number(q.limit) - Number(q.usage ?? 0) : null;
    },
  };
}

export interface DriveAccessReport {
  ok: boolean; signedIn: boolean; scopes: string[];
  /** "full" can read and update files the owner uploaded by hand; "app-files-only" can touch only files this app created. */
  reach: "full" | "app-files-only" | "none";
  archive: { configured: boolean; visible: boolean; canRead: boolean; canUpdate: boolean; megabytes: number | null };
  folder: { configured: boolean; visible: boolean; canCreateFiles: boolean };
  temporaryFile: { tested: boolean; uploaded: boolean; readBackMatches: boolean; updateMatches: boolean; removed: boolean };
  freeDriveMegabytes: number | null; problems: string[];
}
const sha = (data: Buffer) => createHash("sha256").update(data).digest("hex");
/**
 * Proves the sign-in works and what it may touch, without changing any existing file. With `temporaryFile`, a small throwaway
 * file is created in the folder, read back, replaced, read back again and deleted. File and folder IDs are never printed.
 */
export async function checkDriveAccess(drive: OwnerDrive, o: { archiveFileId?: string | undefined; folderId?: string | undefined; temporaryFile: boolean; workDir: string }): Promise<DriveAccessReport> {
  const report: DriveAccessReport = { ok: false, signedIn: false, scopes: [], reach: "none",
    archive: { configured: Boolean(o.archiveFileId), visible: false, canRead: false, canUpdate: false, megabytes: null },
    folder: { configured: Boolean(o.folderId), visible: false, canCreateFiles: false },
    temporaryFile: { tested: false, uploaded: false, readBackMatches: false, updateMatches: false, removed: false }, freeDriveMegabytes: null, problems: [] };
  const note = (error: unknown) => report.problems.push(error instanceof Error ? error.message : "Unknown Google Drive error");
  try { report.scopes = (await drive.scopes()).map((s) => s.replace("https://www.googleapis.com/auth/", "")); report.signedIn = true; }
  catch (error) { note(error); return report; }
  report.reach = report.scopes.includes("drive") ? "full" : report.scopes.includes("drive.file") ? "app-files-only" : "none";
  if (report.reach === "none") report.problems.push("This sign-in was not granted any Google Drive file permission");
  const limited = "This sign-in can only see files ASTR itself created (drive.file permission). Create a new refresh token with the full drive permission to reach files and folders you made by hand.";
  if (o.archiveFileId) try {
    const file = await drive.info(o.archiveFileId);
    if (!file || file.trashed) report.problems.push(`The existing archive file is not visible to this sign-in. ${report.reach === "app-files-only" ? limited : "Check GDRIVE_ARCHIVE_FILE_ID."}`);
    else report.archive = { configured: true, visible: true, canRead: file.canDownload, canUpdate: file.canEdit, megabytes: file.bytes === null ? null : Math.round(file.bytes / 1e6) };
  } catch (error) { note(error); }
  if (o.folderId) try {
    const dir = await drive.info(o.folderId);
    if (!dir || dir.trashed || !dir.isFolder) report.problems.push(`The archive folder is not visible to this sign-in. ${report.reach === "app-files-only" ? limited : "Check GDRIVE_FOLDER_ID."}`);
    else { report.folder = { configured: true, visible: true, canCreateFiles: dir.canAddChildren }; if (!dir.canAddChildren) report.problems.push("This sign-in may not create files in the archive folder"); }
  } catch (error) { note(error); }
  try { const free = await drive.freeBytes(); report.freeDriveMegabytes = free === null ? null : Math.round(free / 1e6); } catch { /* Informational only. */ }
  if (o.temporaryFile && (!o.folderId || report.folder.canCreateFiles)) {
    const t = report.temporaryFile; t.tested = true;
    const name = `astr-access-test-${Date.now()}.zip`, local = join(o.workDir, name), back = join(o.workDir, `${name}.back`);
    let id: string | null = null;
    try {
      await mkdir(o.workDir, { recursive: true });
      const first = randomBytes(2048), second = randomBytes(4096);
      await writeFile(local, first);
      id = await drive.upload(name, local); t.uploaded = true;
      await drive.download(id, back); t.readBackMatches = sha(await readFile(back)) === sha(first);
      await writeFile(local, second); await rm(back, { force: true });
      await drive.update(id, local); await drive.download(id, back); t.updateMatches = sha(await readFile(back)) === sha(second);
      if (!t.readBackMatches || !t.updateMatches) report.problems.push("The temporary test file did not read back exactly as written");
    } catch (error) { note(error); }
    finally {
      if (id) try { await drive.remove(id); t.removed = true; } catch (error) { note(error); }
      await rm(local, { force: true }); await rm(back, { force: true });
    }
  }
  report.ok = report.problems.length === 0;
  return report;
}
