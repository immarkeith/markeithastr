import { isCalendarDate } from "../research/entity-history";
export interface RelationshipProfile {
  ticker:string; company:string; mode:string; scope:string; priceEligibleFrom:string; priceEligibleTo:string|null;
  searchTerms:string[]; sourceLeads:string[]; status:string;
}
export interface RelationshipObservation {
  ticker:string; subject:string; type:string; publicDate:string; startDate:string|null; endDate:string|null;
  endPublicDate?:string; scope:string; sources:string[]; status:string; pointInTimeTradeEligible:false;
}
export interface RelationshipRegister { version:string; profiles:RelationshipProfile[]; observations:RelationshipObservation[] }
const normalize=(s:string)=>" "+s.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim()+" ";
const matches=(value:string,term:string)=>normalize(term).trim().length>=3&&normalize(value).includes(normalize(term));
export function validateRegister(reg:RelationshipRegister,tickers:readonly string[]){
  const keys=reg.profiles.map(p=>p.ticker);
  if(new Set(keys).size!==keys.length||keys.length!==new Set(tickers).size||tickers.some(t=>!keys.includes(t)))throw Error("Relationship register must cover the exact Sports universe");
  for(const p of reg.profiles)if(!p.searchTerms.length||p.searchTerms.some(x=>!x.trim())||!isCalendarDate(p.priceEligibleFrom)||(p.priceEligibleTo!==null&&!isCalendarDate(p.priceEligibleTo)))throw Error("Invalid relationship profile: "+p.ticker);
  for(const o of reg.observations){
    if(!keys.includes(o.ticker)||!o.subject.trim()||!isCalendarDate(o.publicDate)||!o.sources.length||o.sources.some(s=>{try{return new URL(s).protocol!=="https:"}catch{return true}})||o.pointInTimeTradeEligible!==false)throw Error("Invalid sourced relationship observation");
    if(o.startDate!==null&&!isCalendarDate(o.startDate)||o.endDate!==null&&!isCalendarDate(o.endDate)||o.endPublicDate!==undefined&&!isCalendarDate(o.endPublicDate))throw Error("Invalid relationship dates");
  }
}
export function lookupRelationships(reg:RelationshipRegister,content:string,date:string){
  if(!isCalendarDate(date))throw Error("Invalid article date");
  return reg.profiles.filter(p=>p.priceEligibleFrom<=date&&(!p.priceEligibleTo||p.priceEligibleTo>date)).flatMap(p=>{
    const terms=p.searchTerms.filter(x=>matches(content,x));
    const observations=reg.observations.filter(o=>o.ticker===p.ticker&&o.publicDate<=date&&matches(content,o.subject)).map(o=>{
      // Keep later termination knowledge out of earlier dates; never imply an unknown end is perpetual.
      const endKnown=o.endDate!==null&&(o.endPublicDate??o.publicDate)<=date;
      return {subject:o.subject,type:o.type,publicDate:o.publicDate,startDate:o.startDate,endDate:endKnown?o.endDate:null,
        state:endKnown&&o.endDate!<=date?"ended_or_end_date":o.startDate&&o.startDate>date?"not_yet_effective":"documented_observation",
        sources:o.endPublicDate&&o.endPublicDate>date?[]:o.sources,scope:o.endPublicDate&&o.endPublicDate>date?"Historical observation; later revision withheld.":o.scope,pointInTimeTradeEligible:false as const};
    });
    return terms.length||observations.length?[{ticker:p.ticker,terms,observations,scope:p.scope,mode:p.mode,pointInTimeTradeEligible:false as const}]:[];
  });
}
