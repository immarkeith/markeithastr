import type { SupabaseClient } from "@supabase/supabase-js";
import { isAuthorizedCron } from "../../src/market-data/cron-auth.js";
import { isMarketOpen, recordSelfCheck } from "../../src/market-data/self-check.js";
export async function GET(request: Request): Promise<Response> {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env["CRON_SECRET"])) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { supabaseAdmin } = await import("../../src/integrations/supabase/client.server.js");
    const db = supabaseAdmin as unknown as SupabaseClient, now = new Date();
    // Live timer records checks during the trading session; avoid duplicating that work.
    if (await isMarketOpen(db, now).catch(() => false)) return Response.json({ status: "skipped" });
    const result = await recordSelfCheck(db, now);
    return Response.json({ status: result.ok ? "healthy" : "problems", checked_at: result.checked_at });
  } catch { return Response.json({ error: "Self-check could not be recorded" }, { status: 503 }); }
}
