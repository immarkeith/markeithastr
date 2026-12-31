import type { SupabaseClient } from "@supabase/supabase-js";
import { inspectSelfCheck } from "../../src/market-data/self-check.js";
export async function GET(request: Request): Promise<Response> {
  try {
    const { supabaseAdmin } = await import("../../src/integrations/supabase/client.server.js");
    const db = supabaseAdmin as unknown as SupabaseClient;
    const { data, error } = await db.from("system_self_checks").select("id,checked_at,ok,issues,repairs,note").order("checked_at", { ascending: false }).limit(20);
    if (error) throw new Error("History unavailable");
    const preview = new URL(request.url).searchParams.get("preview") === "1" ? await inspectSelfCheck(db, new Date()) : null;
    return Response.json({ checks: data ?? [], preview }, { headers: { "Cache-Control": "no-store" } });
  } catch { return Response.json({ error: "Self-check history unavailable" }, { status: 503 }); }
}
