import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import type { ReplayConfig, ReplayEvent } from "../src/sports-research/backtest-types";
import type { DiscoveryEvidence } from "../src/sports-research/paired-replay";
import type { Snapshot } from "../src/sports-research/storage";
import { openRawHistory } from "../src/market-data/raw-reader";
import { driveFromEnv } from "../src/market-data/drive-client";
import { adjustForSplits, parseSplits } from "../src/researchers/raw-prices";
import { barsByTicker, computeStudy } from "../src/sports-research/event-study";
import { resolveContext } from "../src/sports-research/formula-v0";

type Row=DiscoveryEvidence & {eventSource:string;relationshipSource:string};
function reaction(series:ReturnType<typeof barsByTicker>,ticker:string,date:string,market:string){
  const sessions=(series.get(market)??[]).map(b=>b.bar_date);
  const observed=sessions.find(d=>d>=date),previous=observed?sessions.filter(d=>d<observed).at(-1):undefined;
  const next=observed?sessions.find(d=>d>observed):undefined;
  const ret=(symbol:string,from:string|undefined,to:string|undefined)=>{const s=series.get(symbol)??[];const a=s.find(b=>b.bar_date===from),b=s.find(b=>b.bar_date===to);return a&&b&&a.close>0?b.close/a.close-1:null;};
  const stock=ret(ticker,previous,observed),benchmark=ret(market,previous,observed);
  return {publicationDate:date,previousSession:previous??null,firstSessionOnOrAfterPublication:observed??null,nextSession:next??null,stockCloseToCloseReturn:stock,marketCloseToCloseReturn:benchmark,marketAdjustedReturn:stock!==null&&benchmark!==null?stock-benchmark:null,nextSessionReturn:ret(ticker,observed,next),note:"Date-level reaction, not proof of causation or an executable trade. News after close may affect the next session."};
}
type Manifest={config:Omit<ReplayConfig,"candidates">;evidence:Row[];sourceCoverage:string[]};
const arg=(name:string)=>{const i=process.argv.indexOf("--"+name);return i>=0?process.argv[i+1]:undefined;};
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
async function main(){
  const folder=arg("out"); if(!folder)throw new Error("--out required");
  const auto=process.argv.includes("--auto");
  const manifest=JSON.parse(await readFile(join(folder,"evidence.json"),"utf8")) as Manifest;
  const {SportsResearchStore}=await import("../src/sports-research/supabase-store");
  const store=auto?new SportsResearchStore():null;
  const candidates=new Map<string,{event:ReplayEvent;row:Row}>();
  for(const row of manifest.evidence){
    const event=manifest.config.events.find(e=>e.key===row.candidate.eventKey);
    if(event)candidates.set(row.candidate.key,{event,row});
  }
  const already=new Set<string>();
  if(store){
    for(const item of await store.list("evaluations")){
      if(item.payload["kind"]==="automatic_sports_lead_study"&&item.payload["status"]==="resolved"&&typeof item.payload["candidate_key"]==="string")already.add(item.payload["candidate_key"]);
    }
    for(const item of await store.list("sourceEvidence")){
      if(item.payload["kind"]!=="automatic_research_candidate")continue;
      const event=item.payload["event"] as unknown as ReplayEvent;
      const row=item.payload["row"] as unknown as Row;
      if(event?.key&&row?.candidate?.key)candidates.set(row.candidate.key,{event,row});
    }
  }
  const pending=[...candidates.values()].filter(x=>!already.has(x.row.candidate.key));
  await mkdir(folder,{recursive:true});
  if(!pending.length){
    await writeFile(join(folder,"market-studies.json"),JSON.stringify({reason:"no new or unfinished ticker-linked leads",studies:[]},null,2));
    console.log("No new or unfinished ticker-linked leads to test.");return;
  }
  const raw=await openRawHistory({feed:"sip",drive:driveFromEnv(),cacheDir:"/tmp/astr/sports-paired"});
  const cutoff=raw.through<manifest.config.endDate?raw.through:manifest.config.endDate;
  const tickers=[manifest.config.marketTicker,...pending.flatMap(x=>[x.row.candidate.ticker,...x.row.candidate.peers])];
  const bars=adjustForSplits(await raw.history.getBars([...new Set(tickers)],cutoff),parseSplits(raw.actions));
  const series=barsByTicker(bars);
  const sessions=(series.get(manifest.config.marketTicker)??[]).map(b=>b.bar_date);
  const entryDates=new Set([...candidates.values()].map(x=>sessions.find(d=>d>x.event.occurredDate)).filter((d):d is string=>!!d));
  const records:{category:"evaluations";key:string;payload:Snapshot}[]=[];
  const studies:Snapshot[]=[];
  for(const {event,row} of pending){
    const c=row.candidate,entry=sessions.find(d=>d>event.occurredDate);
    const study=entry?computeStudy({...manifest.config,candidates:[]},c,entry,resolveContext(c.role).horizon_sessions,series,entryDates):null;
    const status=study?.status==="resolved"?"resolved":"pending_or_missing";
    const payload=JSON.parse(JSON.stringify({kind:"automatic_sports_lead_study",candidate_key:c.key,event_key:event.key,ticker:c.ticker,event_date:event.occurredDate,entry_date:entry??null,status,source_url:row.eventSource,headline:event.name,relationship_status:c.parentEvidenceStatus==="verified"&&c.exposureEvidenceStatus==="verified"?"verified_announcement":"unverified",predictive_accuracy_eligible:false,price_feed:raw.feed,publicationReaction:reaction(series,c.ticker,event.occurredDate,manifest.config.marketTicker),study})) as Snapshot;
    studies.push(payload);
    if(store&&status==="resolved")records.push({category:"evaluations",key:"sports-lead-study:"+hash(payload),payload});
  }
  if(store&&records.length)await store.appendBatch(records,430000000);
  await writeFile(join(folder,"market-studies.json"),JSON.stringify({cutoff,source:"raw SIP; split-adjusted",note:"Exploratory market reactions, not validated relationships, trade signals or predictive accuracy.",studies},null,2));
  console.log(JSON.stringify({candidates:pending.length,resolved:studies.filter(s=>s["status"]==="resolved").length,unresolved:studies.filter(s=>s["status"]!=="resolved").length,cutoff}));
}
main().catch(e=>{console.error(e instanceof Error?e.message:"Sports lead study failed");process.exitCode=1;});
