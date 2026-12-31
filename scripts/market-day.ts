import type { SupabaseClient } from "@supabase/supabase-js";
import { spawnSync } from "node:child_process";
import { appendFile } from "node:fs/promises";
import { completedSessions, easternDate } from "../src/market-data/calendar";
import { failureReason } from "../src/market-data/collection-attempts";
import { duePasses, planDay } from "../src/market-data/market-day";
import { readSummary, SIP_DELAY_MS } from "../src/market-data/sip-market";
import { sipClient } from "./sip-market";

// Follows one trading day: every fifteen minutes the live (IEX) pull, the previous interval from SIP, then the researcher update.
// Each part is its own process with its own time limit, so one failing or hanging never stops the others or the next pull.
//   --minutes N   stop starting passes after this long and hand over (GitHub ends a job at six hours)
//   --resume      second half of the same run: continue an unfinished session, otherwise do nothing
//   --plan        print the day's timetable and stop
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const flag = (name: string) => process.argv.includes(`--${name}`);
const sleepUntil = async (time: number) => { while (Date.now() < time) await new Promise((r) => setTimeout(r, Math.min(60_000, time - Date.now()))); };
const eastern = (time: number) => new Date(time).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });

type Part = "collection" | "sip" | "research";
const PARTS: Array<{ part: Part; label: string; args: string[]; minutes: number }> = [
  { part: "collection", label: "Live prices", minutes: 10, args: ["scripts/universal-intraday.ts", "--write", "--budget-bytes", "430000000", "--holdings", "/tmp/astr/holdings.json", "--forward-only"] },
  { part: "sip", label: "Consolidated prices", minutes: 12, args: ["scripts/sip-market.ts", "--mode", "delayed", "--write"] },
  { part: "research", label: "Researcher update", minutes: 8, args: ["scripts/researcher-session.ts", "--write"] },
];
const latest: Record<Part, "ok" | "failed"> = { collection: "ok", sip: "ok", research: "ok" };
const lines: string[] = [];
function pass(due: number | null) {
  const env = { ...process.env, ...(due === null ? {} : { ASTR_DUE: new Date(due).toISOString() }) }, cells: string[] = [], began = Date.now();
  for (const p of PARTS) {
    console.log(`::group::${eastern(Date.now())} ${p.label}`);
    // One plain process, so the time limit stops the work itself and not just a wrapper around it.
    const r = spawnSync(process.execPath, ["--import", "tsx", ...p.args], { stdio: "inherit", env, timeout: p.minutes * 60_000, killSignal: "SIGKILL" });
    console.log("::endgroup::");
    latest[p.part] = r.status === 0 ? "ok" : "failed";
    cells.push(r.status === 0 ? "done" : r.signal ? `stopped after ${p.minutes} minutes` : "**failed**");
    if (r.status !== 0) console.log(`::warning::${p.label} did not finish at ${eastern(Date.now())}; the next pass makes up anything missing`);
  }
  lines.push(`| ${eastern(began)} | ${cells.join(" | ")} |`);
}
async function output(values: Record<string, string>) {
  if (process.env["GITHUB_OUTPUT"]) await appendFile(process.env["GITHUB_OUTPUT"], Object.entries(values).map(([k, v]) => `${k}=${v}\n`).join(""));
  if (process.env["GITHUB_STEP_SUMMARY"] && lines.length) await appendFile(process.env["GITHUB_STEP_SUMMARY"], `### Trading day\n\n| Eastern time | ${PARTS.map((p) => p.label).join(" | ")} |\n|---|---|---|---|\n${lines.join("\n")}\n`);
  console.log(JSON.stringify({ passes: lines.length, ...values }));
}
/** Whether today's session has ended and still lacks its reconciled file. Unknown counts as no: the close run has its own schedule. */
async function closeIsDue(today: string, ended: boolean): Promise<boolean> {
  if (!ended) return false;
  try {
    const { openSipFiles } = await import("../src/market-data/sip-files");
    const files = await openSipFiles((await import("../src/integrations/supabase/client.server")).supabaseAdmin as unknown as SupabaseClient, { create: false });
    return await readSummary(files, today) === null;
  } catch (error) { console.log(`::warning::Could not check today's reconciliation: ${failureReason(error)}`); return false; }
}
async function main() {
  const minutes = Number(arg("minutes") ?? 320);
  if (!Number.isFinite(minutes) || minutes <= 0) throw new Error("Invalid --minutes");
  const stopAt = Date.now() + minutes * 60_000, now = arg("now") ? new Date(arg("now")!) : new Date(), today = easternDate(now);
  // A calendar problem must not cost the day its prices: one pass still runs, and each part reports its own error.
  const calendar = await sipClient().getCalendar(today, today).catch((error: unknown) => { console.log(`::warning::Exchange calendar unavailable: ${failureReason(error)}`); return []; });
  const plan = planDay(calendar.find((s) => s.date === today), now);
  if (flag("plan")) { console.log(JSON.stringify(plan.follow ? { today, passes: plan.passes.map(eastern), reconcileAt: eastern(plan.reconcileAt) } : { today, ...plan }, null, 1)); return; }
  let more = false;
  if (!plan.follow) {
    console.log(plan.reason);
    if (!flag("resume")) pass(null);
  } else {
    console.log(`Following today's session: ${plan.passes.length} passes, next at ${eastern(plan.passes[0]!)}`);
    for (let left = plan.passes; left.length;) {
      const next = left[0]!;
      if (next >= stopAt) { more = true; break; }
      await sleepUntil(next);
      pass(next);
      left = duePasses(left.slice(1), Date.now());
    }
    if (!more && plan.reconcileAt < stopAt) await sleepUntil(plan.reconcileAt);
    else if (!more) more = true;
  }
  const close = !more && await closeIsDue(today, completedSessions(calendar, new Date(), SIP_DELAY_MS / 60_000).some((s) => s.date === today));
  // Only the last state counts as a failure: every pass collects whatever earlier ones missed.
  await output({ more: more ? "yes" : "no", close: close ? "yes" : "no", ...latest });
}
main().catch((error: unknown) => { console.error(`::error::${failureReason(error)}`); process.exitCode = 1; });
