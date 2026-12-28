import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import type { ReplayConfig, ReplayEvent, ReplayCandidate } from "../src/sports-research/backtest-types";
import type { ContinuousConfig } from "../src/sports-research/continuous/types";
import type { DiscoveryEvidence } from "../src/sports-research/paired-replay";
import type { Snapshot, SportsCategory } from "../src/sports-research/storage";
import { isCalendarDate } from "../src/research/entity-history";
import { AlpacaMarketDataClient } from "../src/market-data/alpaca";
import { easternDate } from "../src/market-data/calendar";
import { verifyDirectAnnouncement, verifyIndirectAnnouncement } from "../src/sports-research/source-verification";
import { lookupRelationships, validateRegister, type RelationshipRegister } from "../src/sports-research/relationship-register";

const arg = (name: string) => { const i = process.argv.indexOf("--" + name); return i >= 0 ? process.argv[i + 1] : undefined; };
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const sport = /\b(athlet(?:e|es|ic)|sports?|basketball|baseball|football|NBA|WNBA|MLB|NCAA|NFL|team|league|tournament|championship|playoffs|finals)\b/i;
const link = /\b(sponsor(?:s|ed|ship)?|endorse(?:s|d|ment)?|sign(?:s|ed|ing)?|contract|partnership|partner(?:s|ed)?|deal|wear(?:s|ing)?|wore|footwear|sneakers?|jerseys?|equipment|apparel|rights|broadcast|owned by|subsidiary|parent company|acquir(?:e|es|ed|ing))\b/i;
const material = /\b(earnings|revenue|sales|guidance|profit|loss|forecast|acquisition|merger|lawsuit|recall|restructur\w*|layoffs?|downgrade|upgrade|contract|partnership|endorsement|sponsor\w*|terminat\w*|split(?:s|ting)?|part(?:s|ed|ing)? ways|end(?:s|ed|ing)?|renew\w*|sign(?:s|ed|ing)?|launch\w*|rights)\b/i;
const q = '(athlete OR sports OR basketball OR baseball OR football OR NBA OR WNBA OR MLB OR NCAA OR NFL) AND (endorsement OR sponsorship OR contract OR footwear OR apparel OR equipment OR partnership OR "wearing" OR "owned by" OR "broadcast rights" OR championship OR playoffs)';
type Article = { provider: string; url: string; title: string; excerpt: string; published: string; revised: string | null; symbols: string[] };
type Coverage = { provider: string; start: string; end: string; status: string; pages: number; received: number };
const key = process.env["NEWS_KEY"];
const ak = process.env["ALPACA_LIVE_KEY_ID"], as = process.env["ALPACA_LIVE_SECRET_KEY"];
const day = (s: string) => s.slice(0,10);
const add = (d: string, n: number) => new Date(Date.parse(d+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
const validUrl = (s: unknown): s is string => { try { return typeof s === "string" && new URL(s).protocol === "https:"; } catch { return false; } };
const timestamp = (s: unknown): s is string => typeof s === "string" && Number.isFinite(Date.parse(s));
function clean(s: unknown) { return typeof s === "string" ? s.replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim().slice(0,1200) : ""; }
async function request(url: URL, headers: Record<string,string>) {
  const response = await fetch(url, {headers, signal: AbortSignal.timeout(25000)});
  if (!response.ok) throw new Error("HTTP "+response.status);
  return await response.json();
}
function article(provider: string, row: any, registry?: RelationshipRegister): Article | null {
  const published = provider === "alpaca" ? row.created_at : row.publishedAt;
  if (!timestamp(published) || !validUrl(row.url)) return null;
  const title = clean(row.headline ?? row.title), excerpt = clean(row.summary ?? row.description);
  if (!title || (!sport.test(title+" "+excerpt)&&!/\b(owned by|subsidiary of|parent company)\b/i.test(title+" "+excerpt)&&!(registry&&material.test(title+" "+excerpt)&&(provider==="alpaca"&&Array.isArray(row.symbols)&&row.symbols.some((s:unknown)=>registry.profiles.some(p=>p.ticker===s))||lookupRelationships(registry,title+" "+excerpt,day(new Date(published).toISOString())).length>0)))) return null;
  return {provider,url:row.url,title,excerpt,published:new Date(published).toISOString(),
    revised:timestamp(row.updated_at)?new Date(row.updated_at).toISOString():null,
    symbols:Array.isArray(row.symbols)?row.symbols.filter((x: unknown): x is string=>typeof x==="string" && /^[A-Z][A-Z0-9.-]{0,9}$/.test(x)):[]};
}
async function collect(provider: "newsapi"|"alpaca", start: string, end: string, tickers: string[], rows: Article[], registry?: RelationshipRegister): Promise<Coverage> {
  const c: Coverage = {provider,start,end,status:"complete_response",pages:0,received:0};
  if (provider==="newsapi" ? !key : !ak || !as) { c.status="credential_not_configured"; return c; }
  let token = "";
  try {
    // A bounded run explicitly reports truncation; never claim full archive coverage.
    for(let page=1;page<=20;page++) {
      const url = new URL(provider==="newsapi"?"https://newsapi.org/v2/everything":"https://data.alpaca.markets/v1beta1/news");
      const headers: Record<string,string> = provider==="newsapi"?{"X-Api-Key":key!}:{"APCA-API-KEY-ID":ak!,"APCA-API-SECRET-KEY":as!};
      if(provider==="newsapi") {
        url.search = new URLSearchParams({q,from:start,to:end+"T23:59:59Z",language:"en",sortBy:"publishedAt",pageSize:"100",page:String(page)}).toString();
      } else {
        url.search = new URLSearchParams({symbols:tickers.join(","),start:start+"T00:00:00Z",end:end+"T23:59:59Z",sort:"asc",limit:"50",...(token?{page_token:token}:{})}).toString();
      }
      const body=await request(url,headers);
      const items=provider==="newsapi"?body.articles:body.news;
      if(!Array.isArray(items)) throw new Error("Invalid provider response");
      c.pages++; c.received+=items.length;
      for(const item of items){const a=article(provider,item,registry);if(a && day(a.published)>=start && day(a.published)<=end)rows.push(a);}
      if(provider==="newsapi"){if(c.received>=Number(body.totalResults)||!items.length)return c;}
      else {const next=body.next_page_token;if(!next)return c;if(next===token)throw new Error("Repeated page token");token=next;}
    }
    c.status="possibly_truncated_page_limit";
  } catch(e) { c.status=e instanceof Error && /^HTTP \d+$/.test(e.message)?e.message:"request_failed"; }
  return c;
}
async function main(){
  let start=arg("start"),end=arg("end");
  const out=arg("out");
  const auto=process.argv.includes("--auto");
  let calendarEvents:{key:string;name:string;date:string;windowStart:string;windowEnd:string}[]=[];
  let selectedRanges:{start:string;end:string}[]|null=null;
  if(auto){
    if(start||end)throw new Error("Automatic discovery chooses its own dates");
    const {SportsResearchStore}=await import("../src/sports-research/supabase-store");
    const store=new SportsResearchStore();
    const [runs,storedEvents]=await Promise.all([store.list("sourceRuns"),store.list("events")]);
    const today=easternDate(new Date());
    end=today;
    const calendar=JSON.parse(await readFile("data/sports/history-calendar-v2.json","utf8")) as {facts:{category:string;record_key:string;payload:Snapshot}[]};
    // Use the existing cited calendar and stored events; never synthesize missing dates.
    const available=new Map<string,{key:string;name:string;date:string}>();
    for(const item of [...calendar.facts.filter(x=>x.category==="events"),...storedEvents]){
      const date=item.payload["occurred_date"],name=item.payload["name"];
      if(!isCalendarDate(date)||typeof name!=="string"||/cancelled|canceled|postponed/i.test(String(item.payload["status"]??"")))continue;
      const identity=String(item.payload["league"]??"")+":"+name.toLowerCase()+":"+date;
      available.set(identity,{key:item.record_key,name,date});
    }
    // Calendar events choose research dates. Past run history only identifies already-covered days.
    const previous=runs.filter(x=>x.payload["calendar_driven"]===true&&isCalendarDate(x.payload["end"])).map(x=>String(x.payload["end"])).sort().at(-1);
    const since=previous&&previous<today?previous:today;
    const relevant=[...available.values()].filter(x=>x.date>=add(since,-35)&&x.date<=add(today,35));
    const covered=new Set<string>();
    for(const run of runs){
      if(run.payload["calendar_driven"]!==true)continue;
      const spans=run.payload["completed_ranges"];
      if(!Array.isArray(spans))continue;
      for(const span of spans){
        if(!span||typeof span!=="object"||Array.isArray(span))continue;
        const from=span["start"],to=span["end"];
        if(!isCalendarDate(from)||!isCalendarDate(to)||from>to)continue;
        for(let d=from;d<=to;d=add(d,1))covered.add(d);
      }
    }
    const days=new Set<string>();
    if(relevant.length){
      if(!ak||!as)throw Error("Alpaca calendar credentials required for event windows");
      const endpoint=process.env["ALPACA_LIVE_ENDPOINT"];
      const baseUrl=endpoint?.endsWith("/")?endpoint.slice(0,-1):endpoint;
      const tradingBaseUrl=baseUrl?.endsWith("/v2")?baseUrl.slice(0,-3):baseUrl;
      const client=new AlpacaMarketDataClient({keyId:ak,secretKey:as,...(tradingBaseUrl?{tradingBaseUrl}:{})});
      const sessions=(await client.getCalendar(add(since,-70),add(today,70))).map(x=>x.date).sort();
      if(!sessions.length)throw Error("Exchange calendar unavailable");
      for(const event of relevant){
        const before=sessions.filter(x=>x<event.date).slice(-10);
        const after=sessions.filter(x=>x>event.date).slice(0,10);
        const windowStart=before[0],windowEnd=after.at(-1);
        if(!windowStart||before.length<10||!windowEnd||after.length<10||windowStart>today||windowEnd<since)continue;
        calendarEvents.push({...event,windowStart,windowEnd});
        for(let d=windowStart;d<=windowEnd&&d<=today;d=add(d,1)){
          if(!covered.has(d)||d>=add(today,-1))days.add(d);
        }
      }
    }
    selectedRanges=[];
    for(const d of [...days].sort()){
      const last=selectedRanges.at(-1);
      if(last&&add(last.end,1)===d)last.end=d;
      else selectedRanges.push({start:d,end:d});
    }
    start=selectedRanges[0]?.start??today;
    // A day with no active events still lets the downstream study revisit unfinished leads.
  }
  if(!start||!end||!isCalendarDate(start)||!isCalendarDate(end)||start>end||!out)throw new Error("Requires valid inclusive --start YYYY-MM-DD --end YYYY-MM-DD --out directory");
  if(end>new Date().toISOString().slice(0,10))throw new Error("End date cannot be in the future");
  const base=JSON.parse(await readFile("data/sports/backtest-v1.json","utf8")) as ReplayConfig;
  const continuous=JSON.parse(await readFile("data/sports/continuous-v1.json","utf8")) as ContinuousConfig;
  const tickers=[...new Set(continuous.universe.map(x=>x.ticker))];
  const registry=auto||process.argv.includes("--relationships")?JSON.parse(await readFile("data/sports/relationship-register-v1.json","utf8")) as RelationshipRegister:undefined;
  if(registry){
    validateRegister(registry,tickers);
    // A manual homework replay receives only prior relationship knowledge, not the answer about a later termination.
    if(!auto){
      registry.observations=registry.observations.filter(o=>o.publicDate<start!).map(o=>o.endPublicDate&&o.endPublicDate>=start!?
        {...o,endDate:null,scope:"Prior relationship observation; later revision withheld.",sources:[]} :o);
    }
  }
  // Only use public issuer names for ticker resolution, never the preselected event/relationship selectors.
  const profiles=(JSON.parse(await readFile("data/sports/stock-event-candidates-v2.json","utf8")) as {profiles:{company:string;ticker:string}[]}).profiles;
  const normal=(s:string)=>(" "+s.toLowerCase().replace(/[^a-z0-9]+/g," ").trim()+" ");
  const issuerMatches=(s:string)=>profiles.filter(p=>p.company.length>=4&&normal(s).includes(normal(p.company))).map(p=>p.ticker);
  const rows:Article[]=[], coverage:Coverage[]=[];
  // Monthly slices preserve date coverage and prevent the first month from consuming the whole result window.
  const ranges=selectedRanges??[{start,end}];
  for(const range of ranges)for(let from=range.start;from<=range.end;){
    const next=add(from,27),to=next<range.end?next:range.end;
    coverage.push(...await Promise.all([collect("newsapi",from,to,tickers,rows,registry),collect("alpaca",from,to,tickers,rows,registry)]));
    from=add(to,1);
  }
  const completedRanges=coverage.filter(x=>x.status==="complete_response"&&coverage.filter(y=>y.start===x.start&&y.end===x.end&&y.status!=="credential_not_configured").every(y=>y.status==="complete_response")).map(x=>({start:x.start,end:x.end}));
  const unique=[...new Map(rows.map(a=>[hash(JSON.stringify(a)),a])).values()].sort((a,b)=>a.published.localeCompare(b.published));
  // Ask a second, generic ownership question about names the news itself supplies.
  // These results remain leads, not time-verified ownership facts.
  const ownership=new Map<string,{ticker:string;url:string;published:string}[]>();
  const namesIn=(s:string)=>[...s.matchAll(/\b(?:wearing|wears|wore|signed with|signs with|deal with|partnered with|partnership with|endorsement with|endorsement deal with|sponsorship with|sponsorship deal with|sponsored by|endorsed by)\s+(?:the\s+)?([A-Z][A-Za-z0-9&'’-]*(?:\s+[A-Z][A-Za-z0-9&'’-]*){0,2})/g)].map(x=>x[1]!).filter(x=>x.length>=3);
  const names=[...new Set(unique.flatMap(a=>namesIn(a.title+" "+a.excerpt)))];
  const ownershipCoverage:{name:string;status:string}[]=[];
  for(const name of names.slice(0,20)){
    if(!key){ownershipCoverage.push({name,status:"credential_not_configured"});continue;}
    try{
      const url=new URL("https://newsapi.org/v2/everything");
      url.search=new URLSearchParams({q:'"'+name.replace(/["\\]/g,"")+'" AND ("owned by" OR "subsidiary of" OR "parent company" OR "acquired by")',from:add(start,-365),to:end+"T23:59:59Z",language:"en",sortBy:"relevancy",pageSize:"20"}).toString();
      const body=await request(url,{"X-Api-Key":key});
      if(!Array.isArray(body.articles))throw Error("Invalid ownership response");
      const found:{ticker:string;url:string;published:string}[]=[];
      for(const item of body.articles){
        const txt=clean(item.title)+" "+clean(item.description);
        if(!normal(txt).includes(normal(name))||!/\b(owned by|subsidiary of|parent company|acquired by)\b/i.test(txt)||!validUrl(item.url)||!timestamp(item.publishedAt))continue;
        const published=new Date(item.publishedAt).toISOString();
        if(day(published)>end)continue;
        for(const ticker of issuerMatches(txt))found.push({ticker,url:item.url,published});
      }
      ownership.set(name,found);
      ownershipCoverage.push({name,status:Number(body.totalResults)>20?"possibly_truncated":"response_received"});
    }catch(e){ownershipCoverage.push({name,status:e instanceof Error&&/^HTTP \d+$/.test(e.message)?e.message:"request_failed"});}
  }
  if(names.length>20)ownershipCoverage.push({name:"additional discovered names",status:"not_searched_this_run"});
  const events:ReplayEvent[]=[], evidence:(DiscoveryEvidence & {eventSource:string;relationshipSource:string;verification?:ReturnType<typeof verifyDirectAnnouncement>|ReturnType<typeof verifyIndirectAnnouncement>})[]=[];
  const leads:Snapshot[]=[];
  const relationshipChanges:Snapshot[]=[];
  const seen=new Set<string>();
  for(const a of unique){
    const text=a.title+" "+a.excerpt, eventDate=day(a.published);
    const explicit=[...text.matchAll(/\b(?:NYSE|NASDAQ|AMEX)\s*:\s*([A-Z][A-Z0-9.-]{0,9})\b/g)].map(x=>x[1]!).filter(Boolean);
    // Provider tags and explicit exchange references are discovery leads, not proof of ownership or contracts.
    const indirect=namesIn(text).flatMap(name=>ownership.get(name)??[]);
    const registryMatches=registry?lookupRelationships(registry,text,eventDate):[];
    const symbols=[...new Set([...a.symbols,...explicit,...issuerMatches(text),...indirect.map(x=>x.ticker),...registryMatches.map(x=>x.ticker)])];
    const companyNews=!!registry&&symbols.length>0&&material.test(text);
    const related=companyNews||link.test(text)||/\b(championship|playoffs|finals|opening day|tournament|season opener)\b/i.test(text);
    const available=a.revised!==null&&day(a.revised)===eventDate?eventDate:null;
    const eventKey="sports-news:"+hash(a.url+"|"+eventDate);
    leads.push({source_url:a.url,provider:a.provider,title:a.title,excerpt:a.excerpt,published_at:a.published,revised_at:a.revised,possible_tickers:symbols,relationship_register_matches:JSON.parse(JSON.stringify(registryMatches)),possible_parent_sources:indirect.map(x=>({...x})),possible_commercial_link:related,company_news:companyNews,relationship_change_hint:/\b(terminat\w*|part(?:s|ed|ing)? ways|split(?:s|ting)?|end(?:s|ed|ing)?|renew\w*|sign(?:s|ed|ing)?)\b/i.test(text)&&/\b(contract|deal|endorsement|partnership|sponsor\w*)\b/i.test(text),ownership_clue:/\b(owned by|subsidiary|parent company|acquired by)\b/i.test(text),historical_snapshot_status:available?"provider_same_day_revision":"unverified",relationship_status:"unverified"});
    const changeHint=/\b(terminat\w*|part(?:s|ed|ing)? ways|split(?:s|ting)?|end(?:s|ed|ing)?|renew\w*|sign(?:s|ed|ing)?)\b/i.test(text)&&/\b(contract|deal|endorsement|partnership|sponsor\w*)\b/i.test(text);
    if(changeHint)for(const match of registryMatches){
      // A matching headline is an observation for later corroboration, not an authoritative contract edit.
      relationshipChanges.push({kind:"relationship_change_lead",ticker:match.ticker,publication_date:eventDate,source_url:a.url,headline:a.title,excerpt:a.excerpt,prior_matches:JSON.parse(JSON.stringify(match)),status:"pending_corroboration",historical_contract_retained:true});
    }
    if(!related||(!companyNews&&!sport.test(text)&&!registryMatches.some(x=>x.observations.length||x.terms.length>=2)))continue;
    for(const ticker of symbols){
      const member=continuous.universe.find(x=>x.ticker===ticker&&x.eligibleFrom<=eventDate&&(!x.eligibleTo||x.eligibleTo>eventDate));
      if(!member||member.role==="equipment"||member.role==="gaming")continue;
      const peers=continuous.universe.filter(x=>x.ticker!==ticker&&x.role===member.role&&x.eligibleFrom<=eventDate&&(!x.eligibleTo||x.eligibleTo>eventDate)).map(x=>x.ticker);
      if(!peers.length)continue;
      const company=profiles.find(p=>p.ticker===ticker)?.company;
      const input=company?{article:a,articles:unique,company,ticker,date:eventDate,observedDate:easternDate(new Date())}:null;
      const verification=input?(verifyDirectAnnouncement(input)??namesIn(text).map(brand=>verifyIndirectAnnouncement({...input,brand})).find(x=>x!==null)??null):null;
      const canonicalKey=verification?"sports-announcement:"+hash([ticker,verification.subject.toLowerCase(),verification.kind,eventDate,"brand" in verification?verification.brand.toLowerCase():""].join("|")):eventKey;
      const candidateKey=canonicalKey+":"+ticker;
      if(seen.has(candidateKey))continue;seen.add(candidateKey);
      if(!events.some(x=>x.key===canonicalKey))events.push({key:canonicalKey,name:a.title,league:"sports_news",stage:"news_publication",occurredDate:eventDate,announcedDate:available,availabilityStatus:available?"provider_same_day_revision":"unverified"});
      const candidate:ReplayCandidate={key:candidateKey,eventKey:canonicalKey,ticker,role:member.role,relationshipKey:"lead:"+candidateKey,relationshipAnnouncedDate:eventDate,exposureValidFrom:eventDate,exposureValidTo:add(eventDate,1),parentEvidenceStatus:verification?"verified":"unverified_missing",exposureEvidenceStatus:verification?"verified":"unverified_missing",peers:[...new Set(peers)]};
      evidence.push({candidate,eventPublicDate:available,relationshipPublicDate:verification?.publicDate??null,discoveredDate:verification?.observedDate??null,eventSource:a.url,relationshipSource:(verification&&"ownershipSource" in verification?verification.ownershipSource:verification?.corroboratingSource)??indirect.find(x=>x.ticker===ticker)?.url??a.url,...(verification?{verification}:{})});
    }
  }
  const {candidates:_c,events:_e,...method}=base;
  const manifest={config:{...method,key:(registry?"sports-homework:":"sports-blind:")+start+":"+end,startDate:start,endDate:end,events},evidence,sourceCoverage:[...(registry?[JSON.stringify({provider:"relationship_register",version:registry.version,profiles:registry.profiles.length,observations:registry.observations.length,tradeEligibility:"not_granted_by_register"})]:[]),...(auto?[JSON.stringify({provider:"astr_events_calendar",events:calendarEvents,ranges,reason:ranges.length?"event_windows":"no_active_or_uncovered_event_dates"})]:[]),...coverage.map(c=>JSON.stringify(c)),...ownershipCoverage.map(c=>JSON.stringify({provider:"newsapi_ownership",...c}))]};
  await mkdir(out,{recursive:true});
  await writeFile(join(out,"evidence.json"),JSON.stringify(manifest,null,2));
  await writeFile(join(out,"discovery.json"),JSON.stringify({start,end,calendarEvents,ranges,coverage,ownershipCoverage,relationshipRegister:registry?{version:registry.version,profiles:registry.profiles.length,observations:registry.observations.length}:null,relationshipChanges,stockCoverage:tickers.map(ticker=>({ticker,newsLeads:leads.filter(l=>Array.isArray(l["possible_tickers"])&&l["possible_tickers"].includes(ticker)).length,candidates:evidence.filter(e=>e.candidate.ticker===ticker).length})),leads,limitations:["Provider tags and text matches are unverified leads, not verified athlete/brand/parent links.","No historical article revision is assumed available from publication alone.","No full archive coverage is implied by an empty result."]},null,2));
  if(process.argv.includes("--write")){
    const {SportsResearchStore}=await import("../src/sports-research/supabase-store");
    const store=new SportsResearchStore(), budget=430000000;
    const pending:{category:SportsCategory;key:string;payload:Snapshot}[]=[];
    for(const change of relationshipChanges){const id="sports-relationship-change:"+hash(JSON.stringify(change));if(!await store.get("sourceEvidence",id))pending.push({category:"sourceEvidence",key:id,payload:{...change,first_seen_at:new Date().toISOString()}});}
    for(const lead of leads){const id="sports-auto:"+hash(JSON.stringify(lead));if(!await store.get("sourceEvidence",id))pending.push({category:"sourceEvidence",key:id,payload:{...lead,first_seen_at:new Date().toISOString()}});}
    for(const row of evidence){
      const payload=JSON.parse(JSON.stringify({kind:"automatic_research_candidate",event:events.find(e=>e.key===row.candidate.eventKey),row})) as Snapshot;
      const stable=JSON.parse(JSON.stringify(payload));
      if(stable.row){delete stable.row.discoveredDate;if(stable.row.verification)delete stable.row.verification.observedDate;}
      const id="sports-auto-candidate:"+hash(JSON.stringify(stable));
      if(!await store.get("sourceEvidence",id))pending.push({category:"sourceEvidence",key:id,payload:{...payload,first_seen_at:new Date().toISOString()}});
    }
    const runKey="sports-auto-run:"+new Date().toISOString()+":"+hash(start+end);
    pending.push({category:"sourceRuns",key:runKey,payload:{start,end,automatic:auto,calendar_driven:auto,calendar_events:calendarEvents,completed_ranges:completedRanges,coverage_complete:coverage.filter(c=>c.status!=="credential_not_configured").length>0&&coverage.filter(c=>c.status!=="credential_not_configured").every(c=>c.status==="complete_response"),coverage:coverage.map(c=>({...c})),leads:leads.length,candidates:evidence.length}});
    await store.appendBatch(pending,budget);
  }
  console.log(JSON.stringify({start,end,calendarEvents:calendarEvents.length,ranges,coverage,leads:leads.length,candidates:evidence.length,relationshipRegisterProfiles:registry?.profiles.length??0,relationshipRegisterMatches:leads.filter(l=>Array.isArray(l["relationship_register_matches"])&&l["relationship_register_matches"].length>0).length,verifiedCandidates:evidence.filter(x=>x.candidate.parentEvidenceStatus==="verified"&&x.candidate.exposureEvidenceStatus==="verified").length},null,2));
  if(ranges.length&&!coverage.some(c=>c.pages>0))process.exitCode=1;
}
main().catch(e=>{console.error(e instanceof Error?e.message:"Sports discovery failed");process.exitCode=1;});
