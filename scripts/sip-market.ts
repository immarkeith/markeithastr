import type { SupabaseClient } from "@supabase/supabase-js";
import { appendFile, readFile } from "node:fs/promises";
import { AlpacaMarketDataClient, type PriceFeed } from "../src/market-data/alpaca";
import { addUtcDays, completedSessions, easternDate } from "../src/market-data/calendar";
import { beginAttempt, failureReason } from "../src/market-data/collection-attempts";
import { driveFromEnv } from "../src/market-data/drive-client";
import { driveManifest, REQUESTABLE } from "../src/market-data/raw-history";
import { updateRecentRaw } from "../src/market-data/raw-recent";
import { collectDelayed, localSipFiles, readSummary, reconcileSession, researchDecision, SIP_DELAY_MS, storedBytes, type SipFiles } from "../src/market-data/sip-market";

// Consolidated-tape (SIP) prices beside the live single-exchange (IEX) ones. Read-only toward the broker; no order is ever placed.
//   --mode delayed  after each fifteen-minute IEX pass: the intervals SIP will now serve, whole market.
//   --mode close    from 4:30 PM Eastern: the full session again, checked and saved for the latest week, then the raw daily files.
// Without --write everything is pulled and checked but kept only in --work-dir.
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const need = (name: string) => { const value = process.env[name]; if (!value) throw new Error(`Missing required setting: ${name}`); return value; };
/** Full-market sessions kept in ASTR; older ones leave only after the weekend audit has archived them. */
export const SIP_WEEK = 5;

/** Half the provider's shared 200-a-minute allowance, so the live collector always has the rest. */
export function paced(gapMs = 600): typeof fetch {
  let next = 0;
  return async (input, init) => {
    const wait = Math.max(0, next - Date.now());
    next = Math.max(next, Date.now()) + gapMs;
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    return fetch(input, init);
  };
}
export const sipClient = () => new AlpacaMarketDataClient({ keyId: need("ALPACA_LIVE_KEY_ID"), secretKey: need("ALPACA_LIVE_SECRET_KEY"), tradingBaseUrl: process.env["ALPACA_LIVE_ENDPOINT"] || "https://api.alpaca.markets", fetchImpl: paced() });
/** Every listed stock and fund that can have a price. Over-the-counter names have none on either feed. */
export async function marketSymbols(client: AlpacaMarketDataClient): Promise<string[]> {
  return [...new Set((await client.getAssets("active")).filter((a) => a.exchange !== "OTC" && REQUESTABLE.test(a.symbol)).map((a) => a.symbol))].sort();
}

async function main() {
  const started = new Date(), now = arg("now") ? new Date(arg("now")!) : started, mode = arg("mode") ?? "delayed", write = process.argv.includes("--write"), workDir = arg("work-dir") ?? "/tmp/astr/sip";
  if (mode !== "delayed" && mode !== "close") throw new Error("Use --mode delayed or close");
  if (!Number.isFinite(now.getTime())) throw new Error("Invalid --now");
  const db = write ? (need("SUPABASE_URL"), (await import("../src/integrations/supabase/client.server")).supabaseAdmin as unknown as SupabaseClient) : null;
  const finish = db ? await beginAttempt(db, { source: "archive", trigger: process.env["ASTR_TRIGGER"] || "manual", scheduled_for: process.env["ASTR_DUE"] || null, started_at: started.toISOString() }, `SIP ${mode}`) : null;
  try { await collect({ started, now, mode, write, workDir, db, finish }); }
  catch (error) {
    await finish?.({ finished_at: new Date().toISOString(), status: "failed", mode: `sip_${mode}`, session_date: null, bars_received: null, bars_saved: null, failure_reason: failureReason(error) });
    throw error;
  }
}
async function collect({ started, now, mode, write, workDir, db, finish }: { started: Date; now: Date; mode: string; write: boolean; workDir: string; db: SupabaseClient | null; finish: Awaited<ReturnType<typeof beginAttempt>> | null }) {
  const client = sipClient(), today = easternDate(now), calendar = await client.getCalendar(addUtcDays(today, -400), today);
  const files: SipFiles = db ? await (await import("../src/market-data/sip-files")).openSipFiles(db, { create: true }) : localSipFiles(workDir);
  let summary: Record<string, unknown> = {}, errors: string[] = [], bars = 0, session: string | null = null, idle = false;

  if (mode === "delayed") {
    const current = calendar.find((s) => s.date === today);
    session = current?.date ?? null;
    if (!current) { summary = { note: "No trading session today" }; idle = true; }
    else {
      const report = await collectDelayed({ client, files, session: current, symbols: await marketSymbols(client), now });
      bars = report.saved.reduce((n, s) => n + s.bars, 0); idle = !report.saved.length;
      if (report.emptyIntervals.length) errors.push(`SIP returned nothing yet for ${report.emptyIntervals.join(", ")}; the next run asks again`);
      summary = { ...report };
    }
  } else {
    const done = completedSessions(calendar, now, SIP_DELAY_MS / 60_000), week = done.slice(-SIP_WEEK), saved: unknown[] = [];
    const due: typeof week = [];
    for (const s of week) if (!await readSummary(files, s.date)) due.push(s);
    session = week.at(-1)?.date ?? null;
    if (due.length) {
      const symbols = await marketSymbols(client);
      for (const s of due) try { const r = await reconcileSession({ client, files, session: s, symbols, now }); bars += r.rows; saved.push(r); }
      catch (error) { errors.push(`SIP ${s.date}: ${failureReason(error)}`); }
    }
    summary = { week: week.map((s) => s.date), alreadyReconciled: week.length - due.length, reconciled: saved };
    const feeds = (arg("feeds") ?? "sip,iex").split(",") as PriceFeed[];
    if (feeds.some((f) => f !== "sip" && f !== "iex")) throw new Error("Use --feeds sip, iex or sip,iex");
    const drive = write ? driveFromEnv() : null;
    if (write && !drive) errors.push("Google Drive sign-in is not configured, so the raw daily files were not updated");
    // Yearly files end at the last recovery; the days since then are added here, once the regular close has settled.
    if (drive) try {
      const symbols = [...new Set([...await client.getAssets("active"), ...await client.getAssets("inactive")].map((a) => a.symbol))].filter((t) => REQUESTABLE.test(t));
      const raw = await updateRecentRaw({ client, manifest: driveManifest(drive, `${workDir}/index`), drive, write, feeds, sessions: done.map((s) => s.date), tickers: symbols, workDir: `${workDir}/raw`, log: (line) => console.log(line) });
      if (raw.waiting.length) errors.push(`Raw daily ${raw.waiting.join(" and ")} history has no yearly files to continue; run Historical data recovery (daily) once`);
      summary["rawDaily"] = raw;
      idle = !due.length && raw.files.every((f) => f.action === "current");
    } catch (error) { errors.push(`Raw daily update: ${failureReason(error)}`); }
  }
  // The research run is only worth starting when a finished session has not been researched yet.
  if (mode === "close" && process.env["GITHUB_OUTPUT"]) {
    const latest = await readFile("data/research/raw/latest.json", "utf8").then((t) => (JSON.parse(t) as { reviewedThrough: string }).reviewedThrough, () => ""), decision = researchDecision(session, latest);
    await appendFile(process.env["GITHUB_OUTPUT"], `research=${decision.run ? "yes" : "no"}\nmonth=${today.slice(0, 7)}\n`);
    summary["research"] = decision.reason;
    console.log(`::notice title=Department research::${decision.reason}`);
  }
  const megabytes = Math.round((await storedBytes(files)) / 1e5) / 10;
  const out = { mode, written: write, at: now.toISOString(), seconds: Math.round((Date.now() - started.getTime()) / 1000), sipFilesMegabytes: megabytes, databaseRowsWritten: 0, ...summary, errors };
  console.log(JSON.stringify(out, null, 1));
  if (process.env["GITHUB_STEP_SUMMARY"]) await appendFile(process.env["GITHUB_STEP_SUMMARY"], `### SIP prices (${mode})\n\n\`\`\`json\n${JSON.stringify(out, null, 1)}\n\`\`\`\n`);
  for (const e of errors) console.log(`::${mode === "close" ? "error" : "warning"}::${e}`);
  if (errors.length && mode === "close") process.exitCode = 1;
  await finish?.({ finished_at: new Date().toISOString(),
    status: errors.length ? "failed" : idle ? "skipped" : "success", mode: `sip_${mode}`, session_date: session, bars_received: bars, bars_saved: bars, failure_reason: errors[0] ?? null });
}
if (process.argv[1]?.endsWith("sip-market.ts")) main().catch((error: unknown) => { console.error(`::error::${failureReason(error)}`); process.exitCode = 1; });
