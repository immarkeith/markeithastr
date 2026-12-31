import type { SupabaseClient } from "@supabase/supabase-js";
import { appendFile, readFile } from "node:fs/promises";
import { addUtcDays, completedSessions, easternDate } from "../src/market-data/calendar";
import { beginAttempt, failureReason } from "../src/market-data/collection-attempts";
import { localSipFiles, readDay, readSession, SIP_DELAY_MS, type SipFiles } from "../src/market-data/sip-market";
import { gunzipSync, gzipSync } from "node:zlib";
import { RESEARCHERS } from "../src/researchers/registry";
import { departmentOf } from "../src/researchers/universal/standings";
import { emptySession, updateSession, type OpenPosition, type SessionRecord } from "../src/researchers/session-update";
import { floorsFromFile, REVIEW_WINDOWS, type FloorFile, type StockFloor } from "../src/researchers/universal/discovery";
import { sipClient } from "./sip-market";

// Runs after each delayed SIP pull: all seven departments look at the day so far. Skips itself when nothing new has arrived.
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
type Done = { session: string; bars: number };
async function main(): Promise<Done> {
  const now = arg("now") ? new Date(arg("now")!) : new Date(), write = process.argv.includes("--write"), local = arg("local-sip"), today = easternDate(now);
  const files: SipFiles = local ? localSipFiles(local) : await (await import("../src/market-data/sip-files")).openSipFiles((await import("../src/integrations/supabase/client.server")).supabaseAdmin as unknown as SupabaseClient, { create: false });
  const parts = (await files.list(`sip/${today}`)).map((f) => f.name).filter((n) => n.startsWith("part-") || n === "final.csv.gz").sort();
  if (!parts.length) { console.log("No SIP prices for today yet; nothing to update"); return { session: today, bars: 0 }; }
  const path = `research/${today}.json.gz`, saved = await files.read(path), before = saved ? JSON.parse(gunzipSync(saved).toString("utf8")) as SessionRecord : emptySession(today);
  const bars = await readDay(files, today);
  const newest = bars.reduce((m, b) => b.bar_time > m ? b.bar_time : m, ""), known = before.updates.at(-1)?.barsThrough;
  if (known && Date.parse(newest) + 900_000 <= Date.parse(known)) { console.log("No new interval since the last update; nothing to do"); return { session: today, bars: 0 }; }
  const prior = completedSessions(await sipClient().getCalendar(addUtcDays(today, -14), today), now, SIP_DELAY_MS / 60_000).map((s) => s.date).filter((d) => d < today).at(-1);
  // Yesterday's close comes from the same feed, so a gain is never measured between two sources. Bars come sorted by stock and time, so the last one wins.
  const previousClose = new Map<string, number>();
  if (prior) for (const b of await readSession(files, prior).catch(() => [])) previousClose.set(b.ticker, b.close);
  const book = JSON.parse(await readFile("data/research/raw/open-positions.json", "utf8").catch(() => '{"through":null,"positions":[]}')) as { through: string | null; positions: OpenPosition[] };
  // A stop level is only right for the session after the one it was set on.
  const positions = book.through === prior ? book.positions : [];
  const floors = new Map<string, Map<string, StockFloor>>();
  for (const d of Object.keys(REVIEW_WINDOWS)) { const text = await readFile(`data/research/discovery/${d}.json`, "utf8").catch(() => null); if (text) floors.set(d, floorsFromFile(JSON.parse(text) as FloorFile)); }
  const universe = new Map<string, Set<string>>();
  for (const [id, def] of Object.entries(RESEARCHERS)) if (def.universe) universe.set(departmentOf(id), new Set([...(universe.get(departmentOf(id)) ?? []), ...def.universe]));
  universe.set("sports", new Set((JSON.parse(await readFile("data/sports/continuous-v1.json", "utf8")) as { universe: Array<{ ticker: string }> }).universe.map((m) => m.ticker)));
  const { record, newMoves, newTouches } = updateSession(before, { bars, previousClose, positions, floor: (d, t) => floors.get(d)?.get(t)?.floor, universe, now });
  const data = gzipSync(JSON.stringify(record), { level: 9 });
  if (write) await files.write(path, data);
  const summary = { mode: write ? "written" : "dry_run", session: today, barsThrough: record.updates.at(-1)?.barsThrough, stocks: new Set(bars.map((b) => b.ticker)).size, previousCloseFrom: previousClose.size ? prior : null,
    positionsWatched: record.positions.length, ...(positions.length || !book.positions.length ? {} : { note: `Saved stop levels are from ${book.through}, not ${prior}, so they were not used` }),
    newMoves, newStopTouches: newTouches, movesByDepartment: Object.fromEntries(Object.keys(REVIEW_WINDOWS).map((d) => [d, record.moves.filter((m) => m.department === d).length])), stopTouches: record.stopTouches.length, bytes: data.length };
  console.log(JSON.stringify(summary, null, 1));
  if (process.env["GITHUB_STEP_SUMMARY"]) await appendFile(process.env["GITHUB_STEP_SUMMARY"], `### Researcher session update\n\n\`\`\`json\n${JSON.stringify(summary, null, 1)}\n\`\`\`\n`);
  return { session: today, bars: bars.length };
}
/** A failure is reported as a failure here, with its own row in the attempt log. Keeping it away from price collection is the caller's job (scripts/market-day.ts). */
async function run() {
  const started = new Date();
  const db = process.argv.includes("--write") && !arg("local-sip") ? (await import("../src/integrations/supabase/client.server")).supabaseAdmin as unknown as SupabaseClient : null;
  const finish = db ? await beginAttempt(db, { source: "archive", trigger: process.env["ASTR_TRIGGER"] || "manual", scheduled_for: process.env["ASTR_DUE"] || null, started_at: started.toISOString() }, "Researcher update") : null;
  const end = { mode: "research_session", bars_saved: null };
  try {
    const done = await main();
    await finish?.({ ...end, finished_at: new Date().toISOString(), status: done.bars ? "success" : "skipped", session_date: done.session, bars_received: done.bars, failure_reason: null });
  } catch (error) {
    console.log(`::error::Researcher session update failed: ${failureReason(error)}`);
    process.exitCode = 1;
    await finish?.({ ...end, finished_at: new Date().toISOString(), status: "failed", session_date: null, bars_received: null, failure_reason: failureReason(error) });
  }
}
void run();
