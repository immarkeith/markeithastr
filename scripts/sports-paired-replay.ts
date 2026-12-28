import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import type { ReplayConfig } from "../src/sports-research/backtest-types";
import { runPairedSportsReplay, type DiscoveryEvidence } from "../src/sports-research/paired-replay";
import { driveFromEnv } from "../src/market-data/drive-client";
import { openRawHistory } from "../src/market-data/raw-reader";
import { parseManifest } from "../src/market-data/raw-history";
import { adjustForSplits, parseSplits } from "../src/researchers/raw-prices";
import type { ReplayEvent } from "../src/sports-research/backtest-types";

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
  let text = await readFile(file, "utf8");
  const manifest = JSON.parse(text) as Manifest;
  if (!manifest.config?.key || !Array.isArray(manifest.config.events) || !Array.isArray(manifest.evidence) ||
      !Array.isArray(manifest.sourceCoverage) || !manifest.sourceCoverage.length)
    throw new Error("Independently collected evidence and explicit source coverage required");
  const auto=process.argv.includes("--auto");
  const out=arg("out");
  if(auto){
    const {SportsResearchStore}=await import("../src/sports-research/supabase-store");
    const stored=await new SportsResearchStore().list("sourceEvidence");
    const rows=new Map<string,{event:ReplayEvent;row:EvidenceRow}>();
    const verified=(r:EvidenceRow)=>r.candidate.parentEvidenceStatus==="verified"&&r.candidate.exposureEvidenceStatus==="verified";
    const consider=(event:ReplayEvent|undefined,row:EvidenceRow)=>{
      if(!event||!row?.candidate?.key)return;
      const previous=rows.get(row.candidate.key);
      if(!previous||(verified(row)&&!verified(previous.row))||
        (verified(row)===verified(previous.row)&&row.discoveredDate!==null&&
         (previous.row.discoveredDate===null||row.discoveredDate<previous.row.discoveredDate)))rows.set(row.candidate.key,{event,row});
    };
    for(const item of stored)if(item.payload["kind"]==="automatic_research_candidate"){
      consider(item.payload["event"] as unknown as ReplayEvent,item.payload["row"] as unknown as EvidenceRow);
    }
    for(const row of manifest.evidence)consider(manifest.config.events.find(e=>e.key===row.candidate.eventKey),row);
    const all=[...rows.values()].sort((a,b)=>a.row.candidate.key.localeCompare(b.row.candidate.key));
    manifest.evidence=all.map(x=>x.row);
    manifest.config.events=[...new Map(all.map(x=>[x.event.key,x.event])).values()];
    manifest.config.startDate=manifest.config.events.map(e=>e.occurredDate).sort()[0]??manifest.config.startDate;
    manifest.config.key="sports-automatic-paired:"+manifest.config.startDate+":"+manifest.config.endDate;
    manifest.sourceCoverage.push("Includes prior append-only candidate observations; no claim of complete historical news coverage.");
    text=JSON.stringify(manifest);
  }
  if(auto&&!manifest.evidence.some(r=>r.candidate.parentEvidenceStatus==="verified"&&r.candidate.exposureEvidenceStatus==="verified")){
    const report={status:"awaiting_verified_evidence",historical:{status:"not_evaluated",eligibleCandidates:0},hindsight:{status:"not_evaluated",predictiveAccuracyEligible:false,unverifiedCandidates:manifest.evidence.length},sourceCoverage:manifest.sourceCoverage};
    if(out){await mkdir(out,{recursive:true});await writeFile(join(out,"paired-status.json"),JSON.stringify(report,null,2));}
    console.log(JSON.stringify({status:report.status,unverifiedCandidates:manifest.evidence.length}));return;
  }
  const seen = new Set<string>();
  for (const row of manifest.evidence) {
    if (!cited(row.eventSource) || !cited(row.relationshipSource) || seen.has(row.candidate.key))
      throw new Error("Every candidate needs two cited sources and a unique key");
    seen.add(row.candidate.key);
  }
  const index = arg("local-index");
  const raw = await openRawHistory({ feed: "sip", drive: index ? null : driveFromEnv(), cacheDir: arg("cache-dir") ?? "/tmp/astr/sports-paired", ...(index ? { local: parseManifest(await readFile(index, "utf8")) } : {}) });
  const tickers = [manifest.config.marketTicker, ...manifest.evidence.flatMap(row => [row.candidate.ticker, ...row.candidate.peers])];
  if(auto&&raw.through<manifest.config.endDate)manifest.config.endDate=raw.through;
  const bars = adjustForSplits(await raw.history.getBars([...new Set(tickers)], manifest.config.endDate), parseSplits(raw.actions));
  if(auto&&!bars.some(b=>b.ticker===manifest.config.marketTicker&&b.bar_date>=manifest.config.startDate&&b.bar_date<=manifest.config.endDate)){
    const report={status:"awaiting_market_sessions",start:manifest.config.startDate,end:manifest.config.endDate};
    if(out){await mkdir(out,{recursive:true});await writeFile(join(out,"paired-status.json"),JSON.stringify(report,null,2));}
    console.log(JSON.stringify(report));return;
  }
  const fingerprint = digest(text+"|"+manifest.config.endDate);
  const result = runPairedSportsReplay({ ...manifest.config, key: manifest.config.key + ":" + fingerprint }, manifest.evidence, bars);
  const provenance = { inputSha256: fingerprint, feed: raw.feed, basis: raw.history.basis, sourceCoverage: manifest.sourceCoverage,
    sourceVerification: "manifest assertions; independent source collection and verification required", costs: "gross; execution costs not modeled by replay v1", bars: bars.length, paperOnly: true };
  const summary = { provenance, original: result.original.counts, hindsight: result.hindsight.counterfactual.counts, misses: result.hindsight.misses, written: false };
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
