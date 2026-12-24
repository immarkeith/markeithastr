import { createSign } from "node:crypto";
import { createWriteStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { DriveStore } from "./intraday-archive.js";

const API = "https://www.googleapis.com/drive/v3", UPLOAD = "https://www.googleapis.com/upload/drive/v3/files", TOKEN = "https://oauth2.googleapis.com/token";
export const ARCHIVE_FOLDER_NAME = "ASTR 15-minute archive";
const MAX_BYTES = 256 * 1024 * 1024;
const b64 = (value: string | Buffer) => Buffer.from(value).toString("base64url");

/**
 * The owner's own Google Drive, called directly with the owner's credentials (no gateway or third-party runtime).
 * Preferred: the owner's OAuth refresh token (works on a free personal Drive). A service-account key is accepted only
 * together with GDRIVE_FOLDER_ID, for shared drives. Returns null when nothing is configured.
 */
export function driveFromEnv(env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch): DriveStore | null {
  const clientId = env["GDRIVE_CLIENT_ID"], clientSecret = env["GDRIVE_CLIENT_SECRET"], refresh = env["GDRIVE_REFRESH_TOKEN"], key = env["GDRIVE_SERVICE_ACCOUNT_KEY"];
  let folder = env["GDRIVE_FOLDER_ID"] || null;
  const oauth = Boolean(clientId && clientSecret && refresh);
  if (!oauth && !(key && folder)) return null;
  let cached: { value: string; expires: number } | null = null;
  const fail = async (what: string, response: Response) => new Error(`Google Drive ${what} failed (${response.status}): ${(await response.text()).replace(/\s+/g, " ").slice(0, 200)}`);
  async function token(): Promise<string> {
    if (cached && cached.expires > Date.now() + 60_000) return cached.value;
    let body: URLSearchParams;
    if (oauth) body = new URLSearchParams({ client_id: clientId!, client_secret: clientSecret!, refresh_token: refresh!, grant_type: "refresh_token" });
    else {
      const account = JSON.parse(key!) as { client_email: string; private_key: string }, iat = Math.floor(Date.now() / 1000);
      const unsigned = `${b64(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64(JSON.stringify({ iss: account.client_email, scope: "https://www.googleapis.com/auth/drive", aud: TOKEN, iat, exp: iat + 3600 }))}`;
      body = new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${b64(createSign("RSA-SHA256").update(unsigned).sign(account.private_key))}` });
    }
    const response = await fetchImpl(TOKEN, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw await fail("sign-in", response);
    const json = await response.json() as { access_token?: string; expires_in?: number };
    if (!json.access_token) throw new Error("Google Drive sign-in returned no access token");
    cached = { value: json.access_token, expires: Date.now() + (json.expires_in ?? 3000) * 1000 };
    return cached.value;
  }
  const call = async (url: string, init: RequestInit = {}) => fetchImpl(url, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${await token()}` }, signal: AbortSignal.timeout(120_000) });
  const list = async (q: string): Promise<string | null> => {
    const response = await call(`${API}/files?${new URLSearchParams({ q, fields: "files(id)", pageSize: "2", supportsAllDrives: "true", includeItemsFromAllDrives: "true" })}`);
    if (!response.ok) throw await fail("lookup", response);
    return ((await response.json()) as { files?: Array<{ id: string }> }).files?.[0]?.id ?? null;
  };
  async function folderId(): Promise<string> {
    if (folder) return folder;
    folder = await list(`mimeType='application/vnd.google-apps.folder' and name='${ARCHIVE_FOLDER_NAME}' and trashed=false`);
    if (folder) return folder;
    const response = await call(`${API}/files?fields=id`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: ARCHIVE_FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }) });
    if (!response.ok) throw await fail("folder creation", response);
    return folder = ((await response.json()) as { id: string }).id;
  }
  const safe = (name: string) => { if (!/^[\w.-]+$/.test(name)) throw new Error("Unsafe archive file name"); return name; };
  return {
    async find(name) { return list(`name='${safe(name)}' and '${await folderId()}' in parents and trashed=false`); },
    async upload(name, path) {
      const start = await call(`${UPLOAD}?uploadType=resumable&supportsAllDrives=true&fields=id`, { method: "POST", headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "application/zip" }, body: JSON.stringify({ name: safe(name), parents: [await folderId()] }) });
      const session = start.headers.get("location");
      if (!start.ok || !session) throw await fail("upload start", start);
      const sent = await call(session, { method: "PUT", headers: { "Content-Type": "application/zip" }, body: await readFile(path) });
      if (!sent.ok) throw await fail("upload", sent);
      const id = ((await sent.json()) as { id?: string }).id;
      if (!id) throw new Error("Google Drive upload returned no file ID");
      return id;
    },
    async download(id, to) {
      if (!/^[\w-]+$/.test(id)) throw new Error("Unsafe Drive file ID");
      const response = await call(`${API}/files/${id}?alt=media&supportsAllDrives=true`);
      if (!response.ok || !response.body) throw await fail("download", response);
      let bytes = 0;
      const limit = new Transform({ transform(chunk: Buffer, _e, done) { bytes += chunk.length; done(bytes > MAX_BYTES ? new Error("Archive exceeds safe byte limit") : null, chunk); } });
      await pipeline(Readable.fromWeb(response.body as import("node:stream/web").ReadableStream), limit, createWriteStream(to, { flags: "wx" }));
    },
  };
}
