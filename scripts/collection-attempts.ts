// Read-only report: recent collection attempts and, for one session, the fifteen-minute pulls that never started.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "../src/integrations/supabase/client.server";
import { missedPulls, STARTED_MODE, type CollectionAttempt } from "../src/market-data/collection-attempts";
import { easternDate } from "../src/market-data/calendar";
import type { MarketSession } from "../src/market-data/types";

const db = supabaseAdmin as unknown as SupabaseClient;
const flag = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const limit = Math.min(Math.max(Number(flag("limit") ?? 40) || 40, 1), 500);
const { data, error } = await db.from("collection_attempts").select("source,trigger,scheduled_for,started_at,finished_at,status,mode,session_date,bars_received,bars_saved,failure_reason").order("started_at", { ascending: false }).limit(limit);
if (error) throw new Error(`Attempt log unavailable (is migration 0029 applied?): ${error.message}`);
const attempts = data as CollectionAttempt[];
const status = await db.from("collection_status").select("completed_at,sessions").order("completed_at", { ascending: false }).limit(1);
const sessions = ((status.data?.[0]?.["sessions"] ?? []) as MarketSession[]);
const now = new Date(), date = flag("date") ?? sessions.filter((s) => s.date <= easternDate(now)).at(-1)?.date;
const session = sessions.find((s) => s.date === date);
let missed: string[] | null = null;
if (session) {
  const day = await db.from("collection_attempts").select("source,started_at").gte("started_at", `${session.date}T00:00:00Z`).lt("started_at", new Date(Date.parse(`${session.date}T00:00:00Z`) + 2 * 86_400_000).toISOString()).limit(1000);
  if (day.error) throw new Error(day.error.message);
  missed = missedPulls(session, day.data as Array<Pick<CollectionAttempt, "source" | "started_at">>, now);
}
const count = (s: string) => attempts.filter((a) => a.status === s).length;
console.log(JSON.stringify({ recent: { shown: attempts.length, success: count("success"), failed: count("failed"), skipped: count("skipped") },
  // Started but never finished: cut off by a time limit or a stopped machine. Younger ones may still be running.
  cutOff: attempts.filter((a) => a.mode === STARTED_MODE && now.getTime() - Date.parse(a.started_at) > 30 * 60_000).map((a) => ({ what: a.failure_reason, startedAt: a.started_at })),
  session: session?.date ?? null, pullsThatNeverStarted: missed ?? "Calendar for that day is not stored yet", attempts }, null, 2));
