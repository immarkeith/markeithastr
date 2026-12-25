import { describe,expect,it } from "vitest";
import { mkdtemp,writeFile,rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { UnifiedHistory } from "./history.js";
import { loadHistoryMarket,loadMarketCsv } from "../researchers/market.js";
import type { VerifiedArchive } from "./archive-client.js";
import { validateRegistry } from "./archive-registry.js";
const header = "ticker,bar_date,open,high,low,close,volume\n";
const row = { ticker:"SPY",bar_date:"2026-12-08",open:10,high:12,low:9,close:11,volume:100 };
async function fixture(run:(path:string)=>Promise<void>) { const dir=await mkdtemp(join(tmpdir(),"astr-history-test-")); try { const path=join(dir,"bars.csv");await writeFile(path,header+"SPY,2026-12-08,10,12,9,11,100\n");await run(path); } finally { await rm(dir,{recursive:true,force:true}); } }
const archive = (csvPath:string):VerifiedArchive => ({ csvPath,source:"verified_cache",ranges:[{ticker:"SPY",first_date:row.bar_date,last_date:row.bar_date}],spec:{priceBasis:"mixed_legacy",id:"test",driveFileId:"abc",zipSha256:"a".repeat(64),csvSha256:"b".repeat(64),csvName:"bars.csv",rowCount:1,tickerCount:1,firstDate:row.bar_date,lastDate:row.bar_date} });
describe("unified history",()=>{
 it("deduplicates identical archived and database prices",async()=>fixture(async(path)=>{
  const history=new UnifiedHistory([archive(path)],{eachBar:async(_end,visit)=>visit(row)});
  expect(await history.getBars(["SPY"],row.bar_date)).toEqual([row]);
  expect((await loadHistoryMarket(history,"SPY",row.bar_date)).series[0]?.c[0]).toBe(11);
 }));
 it("rejects conflicting overlaps instead of silently choosing a source",async()=>fixture(async(path)=>{
  const history=new UnifiedHistory([archive(path)],{eachBar:async(_end,visit)=>visit({...row,close:12})});
  await expect(history.getBars(["SPY"],row.bar_date)).rejects.toThrow("Conflicting historical prices");
  await expect(loadHistoryMarket(history,"SPY",row.bar_date)).rejects.toThrow("Conflicting historical prices");
 }));
 it("preserves headered/legacy CSV parity and never fills a missing stock",async()=>fixture(async(path)=>{
  const history=new UnifiedHistory([archive(path)]);
  expect(await loadHistoryMarket(history,"SPY",row.bar_date)).toEqual(await loadMarketCsv(path,"SPY",row.bar_date));
  expect(await history.getBars(["AAPL"],row.bar_date)).toEqual([]);
 }));
 it("rejects unsafe or duplicate archive registrations",()=>{
  const spec=archive("x").spec;
  expect(validateRegistry([spec])).toEqual([spec]);
  expect(()=>validateRegistry([spec,spec])).toThrow();
  expect(()=>validateRegistry([{...spec,csvName:"../bars.csv"}])).toThrow();
 });
});
