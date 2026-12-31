import type { SupabaseClient } from "@supabase/supabase-js";
import { failureReason, recordAttempt, scheduledFor } from "../src/market-data/collection-attempts";
import { driveFromEnv } from "../src/market-data/drive-client";
import { AlpacaMarketDataClient } from "../src/market-data/alpaca";
import { archiveIntraday } from "../src/market-data/intraday-archive";
import { openSipFiles } from "../src/market-data/sip-files";
import { cleanupGate } from "../src/market-data/weekend-gate";

function arg(name: string): string | undefined { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; }
/**
 * Saturday archive of fifteen-minute bars to the owner's Google Drive, then cleanup of verified rows older than 30 days.
 * Without --write, or without Drive credentials, it only builds and checks the packages and changes nothing.
 * Cleanup waits for the Saturday audit: without a passed audit for every finished week, copies are made and nothing is deleted.
 * --if-above BYTES runs only when the database has reached that size (the 350 MB warning).
 */
async function run() {
  const started = new Date(), now = arg("now") ? new Date(arg("now")!) : started, write = process.argv.includes("--write");
  if (!process.env["SUPABASE_URL"]) throw new Error("Missing SUPABASE_URL");
  const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");
  const { SupabaseIntradayArchiveStore } = await import("../src/market-data/intraday-archive-store");
  const threshold = arg("if-above");
  if (threshold) {
    const { data, error } = await supabaseAdmin.rpc("intraday_storage_report");
    const bytes = Number((data as { database_bytes?: number } | null)?.database_bytes);
    if (error || !Number.isFinite(bytes)) throw new Error("Cannot read the database size");
    if (bytes < Number(threshold)) { console.log(JSON.stringify({ skipped: true, databaseMegabytes: Math.round(bytes / 1e6), thresholdMegabytes: Math.round(Number(threshold) / 1e6) })); return; }
    console.warn(`::warning::STORAGE ALERT: the database is ${Math.round(bytes / 1e6)} MB; attempting the verified archive cleanup now.`);
  }
  const drive = driveFromEnv();
  if (write && !drive) console.warn("::warning::Google Drive is not configured, so this was a check only: nothing was uploaded or deleted.");
  const client = new AlpacaMarketDataClient({ keyId: process.env["ALPACA_LIVE_KEY_ID"] ?? "", secretKey: process.env["ALPACA_LIVE_SECRET_KEY"] ?? "", tradingBaseUrl: process.env["ALPACA_LIVE_ENDPOINT"] || "https://api.alpaca.markets" });
  const cleanup = await cleanupGate(client, () => openSipFiles(supabaseAdmin as unknown as SupabaseClient, { create: false }), now);
  if (!cleanup.allowed) console.warn(`::warning::Cleanup is held, nothing will be deleted. ${cleanup.reason}`);
  let status: "success" | "failed" | "skipped" = "success", failure: string | null = null, rows = 0;
  try {
    const report = await archiveIntraday({ store: new SupabaseIntradayArchiveStore(), drive, now, write, cleanup, workDir: arg("work-dir") ?? "/tmp/astr/intraday-archive" });
    console.log(JSON.stringify(report, null, 2));
    rows = report.archived.reduce((n, a) => n + a.rows, 0);
    if (!report.written) status = "skipped";
    if (report.blocked.length) { status = "failed"; failure = `${report.blocked.length} archive(s) blocked: ${report.blocked[0]!.reason}`; }
  } catch (error) { status = "failed"; failure = failureReason(error); console.error(failure); }
  if (!failure && !cleanup.allowed) failure = failureReason(`Cleanup held: ${cleanup.reason}`);
  if (status === "failed") process.exitCode = 1;
  if (!write) return;
  await recordAttempt(supabaseAdmin as unknown as SupabaseClient, { source: "archive", trigger: process.env["ASTR_TRIGGER"] || "manual", scheduled_for: scheduledFor(process.env["ASTR_SCHEDULE"], started),
    started_at: started.toISOString(), finished_at: new Date().toISOString(), status, mode: drive ? "drive_archive" : "check_only", session_date: null, bars_received: rows, bars_saved: rows, failure_reason: failure });
}
run().catch((error) => { console.error(failureReason(error)); process.exitCode = 1; });
