import type { SupabaseClient } from "@supabase/supabase-js";
import { appendFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { failureReason, type CollectionAttempt } from "../src/market-data/collection-attempts";
import { driveFromEnv } from "../src/market-data/drive-client";
import { STORAGE_STOP_BYTES } from "../src/market-data/intraday";
import { RETENTION_RULES } from "../src/market-data/retention-screen";
import { openSipFiles } from "../src/market-data/sip-files";
import { loadWeeks, readVerdicts, weekendReport, type AuditVerdict, type Weeks } from "../src/market-data/weekend-gate";
import { sipClient } from "./sip-market";

// Sunday's one summary of the weekend: audit, Google Drive backup, researcher review and storage. Reads only; --write saves the summary
// file. Ends as failed while anything is unfinished, so a green run means the whole weekend is done.
const now = new Date(), problems: string[] = [], tried = async <T>(what: string, read: () => Promise<T>, otherwise: T): Promise<T> => { try { return await read(); } catch (error) { problems.push(`${what} could not be read: ${failureReason(error)}`); return otherwise; } };
const db = (await import("../src/integrations/supabase/client.server")).supabaseAdmin as unknown as SupabaseClient;
const verdicts = await tried("The audit results", async () => readVerdicts(await openSipFiles(db, { create: false })), new Map<string, AuditVerdict>());
const weeks = await tried<Weeks>("The exchange calendar", () => loadWeeks(sipClient(), now, verdicts), new Map());
const attempts = await tried("The run log", async () => {
  const { data, error } = await db.from("collection_attempts").select("started_at,status,mode,failure_reason").in("source", ["archive", "audit"]).gte("started_at", new Date(now.getTime() - 40 * 3_600_000).toISOString()).order("started_at", { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  return data as CollectionAttempt[];
}, []);
const databaseBytes = await tried("The database size", async () => { const { data, error } = await db.rpc("intraday_storage_report"); if (error) throw new Error(error.message); return Number((data as { database_bytes: number }).database_bytes); }, null);
const drive = driveFromEnv();
if (!drive) problems.push("Google Drive sign-in is not configured.");
const free = drive ? await tried("Google Drive free space", () => drive.freeBytes(), null) : null;
// The preparation file counts only when this run's preparation step finished.
const prep = process.env["PREP_OUTCOME"] === "success" ? await tried("Sunday's preparation", async () => {
  const last = (await readdir("data/research/weekly")).filter((f) => f.endsWith("-prep.json")).sort().at(-1)!;
  return JSON.parse(await readFile(`data/research/weekly/${last}`, "utf8")) as { date: string; unfinished: string[] };
}, null) : null;
const report = weekendReport({ weeks, verdicts, attempts, prep, databaseBytes, warnBytes: RETENTION_RULES.warnBytes, stopBytes: STORAGE_STOP_BYTES, freeDriveMegabytes: free === null ? null : Math.round(free / 1e6), problems });
const text = [`## ASTR weekend summary: week of ${report.week ?? "unknown"}`, "", report.finished ? "Everything finished." : `${report.unfinished.length} item(s) still need attention.`, "",
  "### Still unfinished", ...(report.unfinished.length ? report.unfinished.map((u) => `- ${u}`) : ["- Nothing"]), "", "### Finished", ...report.done.map((d) => `- ${d}`), ""].join("\n");
console.log(text);
if (process.env["GITHUB_STEP_SUMMARY"]) await appendFile(process.env["GITHUB_STEP_SUMMARY"], text);
if (process.argv.includes("--write") && report.week) { await mkdir("data/research/weekend", { recursive: true }); await writeFile(`data/research/weekend/${report.sessions.at(-1)}.json`, JSON.stringify({ ...report, checkedAt: now.toISOString() }, null, 1)); }
for (const u of report.unfinished) console.log(`::error::${failureReason(u)}`);
if (!report.finished) process.exitCode = 1;
