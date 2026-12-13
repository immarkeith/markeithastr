import { writeFile } from "node:fs/promises";
import { ResearcherResultsStore } from "../src/researchers/store";
import type { Snapshot, SnapshotValue } from "../src/sports-research/storage";

// Trusted offline export of one saved researcher run for the portable graph page. Reads only; never recomputes results.
const RESEARCHERS: Record<string, { key: string; name: string; coverage?: string }> = {
  "short-term-spike": { key: "short-term-spike:walk-forward:v1", name: "Short-Term Spike Researcher" },
  "consumer-entertainment": { key: "consumer-entertainment:walk-forward:v1", name: "Consumer & Entertainment Researcher", coverage: "57 consumer and entertainment stocks" },
  "byob": { key: "byob:walk-forward:v1", name: "BYOB Researcher", coverage: "15 stocks you supplied" },
  "long-term": { key: "long-term:walk-forward:v1", name: "Long-Term Researcher" },
  "popular": { key: "popular:walk-forward:v1", name: "Popular Researcher" },
  "day-2-day": { key: "day-2-day:walk-forward:v1", name: "Day-2-Day Researcher" },
  // Version 2 candidates are separate saved runs with their own files; the V1 files above are never rewritten by them.
  "day-2-day-v2": { key: "day-2-day:walk-forward:v2", name: "Day-2-Day Researcher · V2" },
  "short-term-spike-v2": { key: "short-term-spike:walk-forward:v2", name: "Short-Term Spike Researcher · V2" },
  "byob-v2": { key: "byob:walk-forward:v2", name: "BYOB Researcher · V2", coverage: "15 stocks you supplied" },
  "long-term-v2": { key: "long-term:walk-forward:v2", name: "Long-Term Researcher · V2" },
  "popular-v2": { key: "popular:walk-forward:v2", name: "Popular Researcher · V2" },
  "consumer-entertainment-v2": { key: "consumer-entertainment:walk-forward:v2", name: "Consumer & Entertainment Researcher · V2", coverage: "57 consumer and entertainment stocks" },
};
const id = process.argv[2] ?? "";
const entry = RESEARCHERS[id];
if (!entry) throw new Error(`Usage: researcher-export.ts <${Object.keys(RESEARCHERS).join("|")}>`);
const store = new ResearcherResultsStore();
const need = async (suffix: string): Promise<Snapshot> => {
  const value = await store.get(`${entry.key}:${suffix}`);
  if (!value) throw new Error(`Saved ${suffix} record missing`);
  return value;
};
const [formula, run, curve, history] = await Promise.all([need("formula"), need("run"), need("curve"), need("trades")]);
const rows = (value: SnapshotValue | undefined): SnapshotValue[][] => {
  if (!Array.isArray(value) || !value.every(Array.isArray)) throw new Error("Saved rows missing");
  return value as SnapshotValue[][];
};
const points = rows(curve["rows"]).map((r) => ({ date: r[0], net: r[1], gross: r[2], returnPct: r[3], drawdown: r[4], benchmark: r[5], daily: r[6], openTrades: r[7] }));
const metrics = run["metrics"];
if (!metrics || typeof metrics !== "object" || Array.isArray(metrics)) throw new Error("Saved metrics missing");
const last = points.at(-1);
if (!last || points.some((p, i) => i > 0 && String(p.date) <= String(points[i - 1]?.date))) throw new Error("Empty or unordered saved curve");
if (Math.abs(Number(last.returnPct) - Number(metrics["total_return_net_pct"])) > 0.00001) throw new Error("Saved curve does not reconcile with run summary");
const trades = rows(history["rows"]);
const resolved = trades.filter((r) => r[9] !== "unresolved");
if (trades.length !== Number(metrics["trades"]) || resolved.length !== Number(metrics["verified_trades"])) throw new Error("Saved trade count mismatch");
await writeFile(`public/data/${id}-baseline.json`, JSON.stringify({
  key: entry.key, methodology: run["methodology_version"], asOf: run["end_date"],
  coverage: entry.coverage ?? `${Number(run["tickers"]).toLocaleString("en-US")} stocks, whole stored market`, metrics, formula, points,
  ...(run["comparison"] ? { comparison: run["comparison"], evidenceStatus: run["evidence_status"] } : {}),
}));
await writeFile(`public/data/${id}-trades.json`, JSON.stringify({
  key: entry.key, formulaVersion: run["methodology_version"], researcher: entry.name, excluded: trades.length - resolved.length,
  columns: history["columns"], exitReasons: history["exit_reasons"], rows: resolved,
}));
console.log(`Exported ${points.length} saved P&L points and ${resolved.length} saved trades for ${entry.name}; terminal reconciled. No database writes.`);
