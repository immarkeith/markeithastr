import { describe,expect,it } from "vitest";
import { createHash } from "node:crypto";
import { mkdtemp,writeFile,rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ZipFile } from "yazl";
import { retrieveArchive } from "./archive-client.js";
import type { ArchiveSpec } from "./archive-registry.js";
async function zipFixture() {
  const csv=Buffer.from("ticker,bar_date,open,high,low,close,volume\nSPY,2026-12-08,10,12,9,11,100\n");
  const z=new ZipFile();z.addBuffer(csv,"bars.csv");z.end();const parts:Buffer[]=[];for await(const part of z.outputStream)parts.push(part as Buffer);
  const zip=Buffer.concat(parts),sha=(b:Buffer)=>createHash("sha256").update(b).digest("hex");
  const spec:ArchiveSpec={priceBasis:"mixed_legacy",id:"test",driveFileId:"abc",zipSha256:sha(zip),csvSha256:sha(csv),csvName:"bars.csv",rowCount:1,tickerCount:1,firstDate:"2026-12-08",lastDate:"2026-12-08"};return {zip,spec};
}
describe("verified Drive cache",()=>{
 it("downloads when missing, reuses only valid cache, and repairs corrupt cache",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"astr-drive-test-"));try {
   const {zip,spec}=await zipFixture();let requests=0;
   const fetchImpl=(async(input:RequestInfo|URL)=>{expect(String(input)).toContain("drive.usercontent.google.com");requests++;return new Response(zip);}) as typeof fetch;
   const first=await retrieveArchive(spec,{cacheDir:dir,fetchImpl});expect(first.source).toBe("google_drive");expect(requests).toBe(1);
   expect((await retrieveArchive(spec,{cacheDir:dir,fetchImpl})).source).toBe("verified_cache");expect(requests).toBe(1);
   await writeFile(first.csvPath,"broken");expect((await retrieveArchive(spec,{cacheDir:dir,fetchImpl})).source).toBe("google_drive");expect(requests).toBe(2);
  }finally{await rm(dir,{recursive:true,force:true});}
 });
 it("fails closed on bad Drive content without another history source",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"astr-drive-test-"));try{const {spec}=await zipFixture();await expect(retrieveArchive(spec,{cacheDir:dir,fetchImpl:(async()=>new Response("<html>not a zip</html>")) as typeof fetch})).rejects.toThrow("ZIP fingerprint mismatch");}finally{await rm(dir,{recursive:true,force:true});}
 });
});
