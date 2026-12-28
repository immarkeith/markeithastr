import type { SupabaseClient } from "@supabase/supabase-js";
import { SIP_BUCKET, type SipFiles } from "./sip-market.js";

/** The private file bucket in the same backend as the database. It is created on first use and is readable only by the service role. */
export async function openSipFiles(db: SupabaseClient, options: { create: boolean }): Promise<SipFiles> {
  const found = await db.storage.getBucket(SIP_BUCKET);
  if (found.data?.public) throw new Error("The SIP price bucket is public; it must be private before anything is saved");
  if (!found.data) {
    if (!options.create) throw new Error(`The SIP price bucket does not exist yet (${found.error?.message ?? "not found"})`);
    const made = await db.storage.createBucket(SIP_BUCKET, { public: false });
    if (made.error && !/already exists/i.test(made.error.message)) throw new Error(`The SIP price bucket could not be created: ${made.error.message}`);
  }
  const bucket = db.storage.from(SIP_BUCKET);
  return {
    async list(prefix) {
      const out: Array<{ name: string; bytes: number }> = [];
      for (let offset = 0; ; offset += 100) {
        const { data, error } = await bucket.list(prefix, { limit: 100, offset, sortBy: { column: "name", order: "asc" } });
        if (error) throw new Error(`SIP file list failed: ${error.message}`);
        for (const f of data) out.push({ name: f.name, bytes: Number((f.metadata as { size?: number } | null)?.size ?? 0) });
        if (data.length < 100) return out;
      }
    },
    async read(path) {
      const { data, error } = await bucket.download(path);
      if (error) {
        const status = (error as { status?: number; originalError?: { status?: number } }).originalError?.status ?? (error as { status?: number }).status;
        if (status === 404 || status === 400 || /not found/i.test(error.message)) return null;
        throw new Error(`SIP file read failed: ${error.message}`);
      }
      return Buffer.from(await data.arrayBuffer());
    },
    async write(path, data) {
      const { error } = await bucket.upload(path, data, { upsert: true, contentType: path.endsWith(".json") ? "application/json" : "application/gzip", cacheControl: "0" });
      if (error) throw new Error(`SIP file save failed: ${error.message}`);
    },
    async remove(paths) { if (!paths.length) return; const { error } = await bucket.remove(paths); if (error) throw new Error(`SIP file removal failed: ${error.message}`); },
  };
}
