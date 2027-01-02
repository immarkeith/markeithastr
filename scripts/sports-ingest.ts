import { SportsResearchStore } from "../src/sports-research/supabase-store";
import { fetchSeason, normalizeEvent } from "../src/sports-research/sources/thesportsdb";
import { LimitKeeper } from "../src/news-evidence/limit-keeper";
import { SPORTS_PAUSE_MS, SPORTS_QUOTA } from "../src/news-evidence/sports-schedule";

/** Usage: tsx scripts/sports-ingest.ts --league 4391 --season 2021 [--budget-bytes N] */
function arg(name: string) { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; }

async function main() {
  const key = process.env["THESPORTSDB_API_KEY"], league = arg("league"), season = arg("season");
  if (!key || !league || !season) throw new Error("Requires THESPORTSDB_API_KEY, --league and --season");
  const budget = Number(arg("budget-bytes") ?? "500000000");
  const store = new SportsResearchStore();
  const seenAt = new Date().toISOString();
  const res = await fetchSeason(key, league, season, new LimitKeeper({ quota: SPORTS_QUOTA, maxRequests: 1, minIntervalMs: SPORTS_PAUSE_MS }).fetch);
  const runKey = `thesportsdb:season:${league}:${season}:${seenAt}`;
  await store.append("sourceEvidence", runKey, { url: res.url, acquired_at: seenAt, response: res.events as never }, budget);
  let stored = 0, skipped = 0;
  for (const raw of res.events) {
    const e = normalizeEvent(raw, seenAt);
    if (!e) { skipped++; continue; }
    try { await store.append("events", e.record_key, e.payload, budget); stored++; }
    catch (err) { if (err instanceof Error && err.message.includes("different evidence")) skipped++; else throw err; }
  }
  const summary = { source: "thesportsdb", league, season, status: res.status, error: res.error ?? null, possibly_truncated: res.possiblyTruncated, received: res.events.length, stored, skipped, started_at: seenAt };
  await store.append("sourceRuns", runKey, summary, budget);
  console.log(JSON.stringify(summary, null, 2));
  if (res.status === "failed") process.exitCode = 1;
}
main().catch((e: unknown) => { console.error(e instanceof Error ? e.message : "Sports ingest failed"); process.exitCode = 1; });
