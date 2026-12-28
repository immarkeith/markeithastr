import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import type { ReplayConfig } from "../src/sports-research/backtest-types";
import { runPairedSportsReplay, type DiscoveryEvidence } from "../src/sports-research/paired-replay";
import { driveFromEnv } from "../src/market-data/drive-client";
import { openRawHistory } from "../src/market-data/raw-reader";
import { parseManifest } from "../src/market-data/raw-history";
import { adjustForSplits, parseSplits } from "../src/researchers/raw-prices";

type EvidenceRow = DiscoveryEvidence & { eventSource: string; relationshipSource: string };
type Manifest = { config: Omit<ReplayConfig, "candidates">; evidence: EvidenceRow[]; sourceCoverage: string[] };
const arg = (name: string) => { const i = process.argv.indexOf("--" + name); return i >= 0 ? process.argv[i + 1] : undefined; };
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
function cited(url: string): boolean {
  try { return new URL(url).protocol === "https:"; } catch { return false; }
}

async function main() {
  const file = arg("file");
  if (!file) throw new Error("Supply an independently collected, frozen evidence manifest with --file; no seeded examples are used");
  const text = await readFile(file, "utf8");
  const manifest = JSON.parse(text) as Manifest;
  if (!manifest.config?.key || !Array.isArray(manifest.config.events) || !Array.isArray(manifest.evidence) ||
      !manifest.evidence.length || !Array.isArray(manifest.sourceCoverage) || !manifest.sourceCoverage.length)
    throw new Error("Nonempty independently collected evidence and explicit source coverage required");
  const seen = new Set<string>();
  for (const row of manifest.evidence) {
    if (!cited(row.eventSource) || !cited(row.relationshipSource) || seen.has(row.candidate.key))
      throw new Error("Every candidate needs two cited sources and a unique key");
    seen.add(row.candidate.key);
  }
  const index = arg("local-index");
  const raw = await openRawHistory({ feed: "sip", drive: index ? null : driveFromEnv(), cacheDir: arg("cache-dir") ?? "/tmp/astr/sports-paired", ...(index ? { local: parseManifest(await readFile(index, "utf8")) } : {}) });
  const tickers = [manifest.config.marketTicker, ...manifest.evidence.flatMap(row => [row.candidate.ticker, ...row.candidate.peers])];
  const bars = adjustForSplits(await raw.history.getBars([...new Set(tickers)], manifest.config.endDate), parseSplits(raw.actions));
  const fingerprint = digest(text);
  const result = runPairedSportsReplay({ ...manifest.config, key: manifest.config.key + ":" + fingerprint }, manifest.evidence, bars);
  const provenance = { inputSha256: fingerprint, feed: raw.feed, basis: raw.history.basis, sourceCoverage: manifest.sourceCoverage,
    sourceVerification: "manifest assertions; independent source collection and verification required", costs: "gross; execution costs not modeled by replay v1", bars: bars.length, paperOnly: true };
  const summary = { provenance, original: result.original.counts, hindsight: result.hindsight.counterfactual.counts, misses: result.hindsight.misses, written: false };
  const out = arg("out");
  if (out) {
    await mkdir(out, { recursive: true });
    // Exclusive creation prevents replacing historical or counterfactual results.
    await writeFile(join(out, fingerprint + "-historical.json"), JSON.stringify({ provenance, ...result.original }, null, 2), { flag: "wx" });
    await writeFile(join(out, fingerprint + "-hindsight.json"), JSON.stringify({ provenance, ...result.hindsight }, null, 2), { flag: "wx" });
    summary.written = true;
  }
  console.log(JSON.stringify(summary, null, 2));
}
main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Paired Sports replay failed"); process.exitCode = 1; });
