// Vercel serverless function: one live fifteen-minute pull, for an independent timer (docs/ASTR_LIVE_TIMER.md). GitHub Actions stays
// the primary collector; this fills an interval only when GitHub has not. The caller sends `Authorization: Bearer $CRON_SECRET`.
import { recordSelfCheck, snapshotMissingReference, verifyReferenceRepairs } from "../../src/market-data/self-check.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AlpacaMarketDataClient } from "../../src/market-data/alpaca.js";
import { runLiveBackup } from "../../src/market-data/backup-run.js";
import { isAuthorizedCron } from "../../src/market-data/cron-auth.js";

export const config = { maxDuration: 300 };

export async function GET(request: Request): Promise<Response> {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env["CRON_SECRET"])) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const keyId = process.env["ALPACA_LIVE_KEY_ID"], secretKey = process.env["ALPACA_LIVE_SECRET_KEY"];
  if (!keyId || !secretKey) return Response.json({ error: "Alpaca credentials missing" }, { status: 500 });
  try {
    const client = new AlpacaMarketDataClient({ keyId, secretKey, tradingBaseUrl: process.env["ALPACA_LIVE_ENDPOINT"] ?? "https://api.alpaca.markets" });
    const { supabaseAdmin } = await import("../../src/integrations/supabase/client.server.js");
    const db = supabaseAdmin as unknown as SupabaseClient;
    // A newly due interval is routine collection, not a repair. Only compare older overdue keys.
    const cutoff = new Date(Date.now() - 15 * 60_000);
    const before = await snapshotMissingReference(db, cutoff);
    const result = await runLiveBackup(client, supabaseAdmin as unknown as SupabaseClient, { now: new Date(), trigger: "vercel-timer" });
    if (result.note !== "No trading session today" && result.note !== "Outside the session's pull times") {
      try { await recordSelfCheck(supabaseAdmin as unknown as SupabaseClient, new Date(), { repairs: await verifyReferenceRepairs(db, cutoff, before), failed: result.status === "failed" }); }
      catch { console.warn("Self-check history could not be saved"); }
    }
    return Response.json(result, { status: result.status === "failed" ? 500 : 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("live backup pull failed", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "Live backup pull failed" }, { status: 500 });
  }
}
