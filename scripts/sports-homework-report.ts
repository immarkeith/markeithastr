import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
type Lead={source_url:string;title:string;excerpt:string;published_at:string;possible_tickers:string[];company_news?:boolean;relationship_change_hint?:boolean;possible_commercial_link?:boolean};
type Study={ticker:string;source_url:string;status:string;publicationReaction?:unknown;study?:unknown};
async function main(){
 const i=process.argv.indexOf("--out"), dir=process.argv[i+1];if(i<0||!dir)throw Error("--out required");
 const discovery=JSON.parse(await readFile(join(dir,"discovery.json"),"utf8")) as {start:string;end:string;coverage:unknown[];stockCoverage:{ticker:string;newsLeads:number;candidates:number}[];leads:Lead[];relationshipChanges:unknown[]};
 const report=JSON.parse(await readFile(join(dir,"market-studies.json"),"utf8")) as {studies:Study[]};
 const studies=new Map(report.studies.map(s=>[s.ticker+"|"+s.source_url,s]));
 const watches=new Map<string,{ticker:string;headline:string;publishedAt:string;source:string;summary:string;reason:string;status:string;stockReaction:unknown;longerStudy:unknown;causationEstablished:false}>();
 for(const lead of discovery.leads){
   if(!lead.company_news&&!lead.possible_commercial_link)continue;
   for(const ticker of lead.possible_tickers){
     const key=ticker+"|"+lead.source_url;
     const study=studies.get(key);
     if(watches.has(key))continue;
     watches.set(key,{ticker,headline:lead.title,publishedAt:lead.published_at,source:lead.source_url,summary:lead.excerpt,
       reason:lead.relationship_change_hint?"Possible commercial relationship change; verify terms and monitor stock":lead.company_news?"Material company development; monitor stock and competing explanations":"Sports commercial development; assess relevance and monitor stock",
       status:study?.status??"pending_market_study",stockReaction:study?.publicationReaction??null,longerStudy:study?.study??null,causationEstablished:false});
   }
 }
 const result={dateRange:{start:discovery.start,end:discovery.end},coverage:discovery.coverage,stockCoverage:discovery.stockCoverage,watchlist:[...watches.values()],relationshipChangeLeads:discovery.relationshipChanges??[],limitations:["Provider coverage is not exhaustive; zero leads is not proof of no events.","Reported news is distinct from confirmed operative relationship changes.","Stock reaction is observational; no trade or causal claim follows automatically."]};
 await writeFile(join(dir,"homework-report.json"),JSON.stringify(result,null,2));
 console.log(JSON.stringify({stocks:result.stockCoverage.length,stocksWithNews:result.stockCoverage.filter(s=>s.newsLeads>0).length,watchItems:result.watchlist.length,relationshipChangeLeads:result.relationshipChangeLeads.length,withStockReaction:result.watchlist.filter(s=>s.stockReaction!==null).length}));
}
main().catch(e=>{console.error(e instanceof Error?e.message:"Homework report failed");process.exitCode=1;});
