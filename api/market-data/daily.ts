// Vercel serverless function: the independent after-close backup trigger. GitHub Actions stays the primary collector.
// Vercel Cron sends `Authorization: Bearer $CRON_SECRET`.
// Every step only adds what is missing (bars are keyed by stock and time), so running after or alongside GitHub creates no duplicates.
import { recordSelfCheck, snapshotMissingReference, verifyReferenceRepairs } from "../../src/market-data/self-check.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AlpacaMarketDataClient } from "../../src/market-data/alpaca.js";
import { runBackup } from "../../src/market-data/backup-run.js";
import { isAuthorizedCron } from "../../src/market-data/cron-auth.js";

export const config = { maxDuration: 300 };

export async function GET(request: Request): Promise<Response> {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env["CRON_SECRET"])) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const keyId = process.env["ALPACA_LIVE_KEY_ID"];
  const secretKey = process.env["ALPACA_LIVE_SECRET_KEY"];
  if (!keyId || !secretKey) return Response.json({ error: "Alpaca credentials missing" }, { status: 500 });
  try {
    const client = new AlpacaMarketDataClient({ keyId, secretKey, tradingBaseUrl: process.env["ALPACA_LIVE_ENDPOINT"] ?? "https://api.alpaca.markets" });
    const { supabaseAdmin } = await import("../../src/integrations/supabase/client.server.js");
    const db = supabaseAdmin as unknown as SupabaseClient, cutoff = new Date();
    const before = await snapshotMissingReference(db, cutoff);
    const result = await runBackup(client, supabaseAdmin as unknown as SupabaseClient, { now: new Date(), trigger: "vercel-cron", deadlineMs: 240_000 });
    try { await recordSelfCheck(supabaseAdmin as unknown as SupabaseClient, new Date(), { repairs: await verifyReferenceRepairs(db, cutoff, before), failed: !result.ok }); }
    catch { console.warn("Self-check history could not be saved"); }
    return Response.json(result, { status: result.ok ? 200 : 207, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("backup run failed", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "Backup run failed" }, { status: 500 });
  }
}
