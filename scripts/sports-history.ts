import { readFile } from "node:fs/promises";
import { importHistory, validateHistory, type HistoryBundle } from "../src/sports-research/history";

function arg(name: string) { const index = process.argv.indexOf(`--${name}`); return index > 0 ? process.argv[index + 1] : undefined; }

async function main() {
  const file = arg("file");
  if (!file) throw new Error("Supply --file with a reviewed, cited historical bundle");
  const bundle = JSON.parse(await readFile(file, "utf8")) as HistoryBundle;
  validateHistory(bundle);
  if (!process.argv.includes("--write")) {
    console.log(JSON.stringify({ mode: "validation_only", bundle: bundle.key, sources: bundle.sources.length, facts: bundle.facts.length, missing_availability: bundle.facts.filter((fact) => fact.payload["available_at"] === null).length, pnl_created: 0 }, null, 2));
    return;
  }
  const budget = Number(arg("budget-bytes"));
  if (!Number.isSafeInteger(budget) || budget <= 0) throw new Error("Writes require an explicit positive --budget-bytes");
  const { SportsResearchStore } = await import("../src/sports-research/supabase-store");
  console.log(JSON.stringify(await importHistory(bundle, new SportsResearchStore(), budget, new Date().toISOString()), null, 2));
}
main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "History import failed"); process.exitCode = 1; });