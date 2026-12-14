import { readFile,writeFile,mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { easternDate } from "../src/market-data/calendar";
import { openHistory } from "../src/market-data/history";
import { loadHistoryMarket } from "../src/researchers/market";
import { RESEARCHERS } from "../src/researchers/registry";
import type { HoldingSnapshot } from "../src/market-data/intraday";
import type { ContinuousConfig } from "../src/sports-research/continuous/types";
import { runContinuousReplay } from "../src/sports-research/continuous/replay";
function arg(name:string):string|undefined {const i=process.argv.indexOf(`--${name}`);return i>=0 ? process.argv[i+1] : undefined;}
const history=await openHistory({includeDatabase:!process.argv.includes("--archive-only")});
const end=arg("end") ?? easternDate(new Date());
const market=await loadHistoryMarket(history,"SPY",end),asOf=market.sessions.at(-1)!;
const sources:HoldingSnapshot[]=[];
for(const [id,def] of Object.entries(RESEARCHERS)) {
  // Recompute an operational paper snapshot without changing any immutable saved formula/P&L record.
  const result=def.run(market);
  sources.push({researcher:id,runKey:`${def.key}:paper-snapshot:${asOf}`,asOf,holdings:result.trades.filter((t)=>t.status==="open").map((t)=>({ticker:t.ticker,entryDate:t.entryDate,exitDate:t.exitDate,status:t.status}))});
}
const config=JSON.parse(await readFile("data/sports/continuous-v1.json","utf8")) as ContinuousConfig;
const sports=runContinuousReplay({...config,endDate:asOf},await history.getBars([config.marketTicker,...config.universe.map((t)=>t.ticker)],asOf));
sources.push({researcher:"sports",runKey:`${config.key}:paper-snapshot:${asOf}`,asOf,holdings:sports.trades.filter((t)=>t.exitDate===null && !t.missingBarDates.length).map((t)=>({ticker:t.ticker,entryDate:t.entryDate,exitDate:null,status:"open"}))});
const out=arg("out") ?? "/tmp/astr/holdings.json";
await mkdir(dirname(out),{recursive:true});await writeFile(out,JSON.stringify(sources));
console.log(JSON.stringify({asOf,researcherVersions:sources.length,heldTickers:[...new Set(sources.flatMap((s)=>s.holdings.map((t)=>t.ticker)))].sort(),savedResultsChanged:false,out},null,2));
