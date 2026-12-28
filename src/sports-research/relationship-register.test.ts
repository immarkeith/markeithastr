import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lookupRelationships, validateRegister, type RelationshipRegister } from "./relationship-register";
const register=JSON.parse(readFileSync("data/sports/relationship-register-v1.json","utf8")) as RelationshipRegister;
const universe=JSON.parse(readFileSync("data/sports/continuous-v1.json","utf8")).universe as {ticker:string}[];
describe("Sports relationship register",()=>{
 it("covers exactly all 100 configured tickers",()=>{ expect(universe).toHaveLength(100); expect(()=>validateRegister(register,universe.map(x=>x.ticker))).not.toThrow(); });
 it("matches brand and athlete references without authorizing trades",()=>{
   const fixture:RelationshipRegister={version:"synthetic",profiles:[{ticker:"XYZ",company:"Example Issuer",mode:"athlete",scope:"hypothesis",priceEligibleFrom:"2020-01-01",priceEligibleTo:null,searchTerms:["Example Brand","Example Athlete"],sourceLeads:[],status:"unverified_research_lead"}],observations:[{ticker:"XYZ",subject:"Example Athlete",type:"endorsement",publicDate:"2025-01-01",startDate:"2025-01-01",endDate:"2025-02-01",endPublicDate:"2025-02-01",scope:"ended",sources:["https://example.com"],status:"source_backed_observation",pointInTimeTradeEligible:false}]};
   const before=lookupRelationships(fixture,"Example Athlete wears Example Brand", "2025-01-15")[0]!;
   expect(before.ticker).toBe("XYZ");expect(before.observations[0]?.endDate).toBeNull();expect(before.observations[0]?.sources).toEqual([]);expect(before.pointInTimeTradeEligible).toBe(false);
   expect(lookupRelationships(fixture,"Example Athlete", "2025-02-02")[0]?.observations[0]?.state).toBe("ended_or_end_date");
   expect(lookupRelationships(fixture,"Example Brands", "2025-01-15")).toEqual([]);
 });
});
