import { isCalendarDate } from "../research/entity-history";

export interface SourceArticle {
  provider:string; url:string; title:string; excerpt:string; published:string; revised:string|null;
}
const escape=(s:string)=>s.replace(/[.*+?^$(){}|[\]\\]/g,"\\$&");
const text=(a:SourceArticle)=>a.title+". "+a.excerpt;
const host=(a:SourceArticle)=>{try{return new URL(a.url).hostname.toLowerCase().replace(/^www\./,"");}catch{return "";}};
const primary=(a:SourceArticle)=>/^(?:[a-z0-9-]+\.)*(?:nba\.com|wnba\.com|mlb\.com|nfl\.com|ncaa\.org|sec\.gov)$/.test(host(a));
const snapshot=(a:SourceArticle,date:string)=>a.provider==="alpaca"&&a.published.slice(0,10)===date&&a.revised!==null&&a.revised.slice(0,10)===date&&Number.isFinite(Date.parse(a.revised))&&Date.parse(a.revised)>=Date.parse(a.published);
const clean=(s:string)=>s.replace(/\s+/g," ").trim();
const caution=/\b(?:rumou?r|reportedly|alleged|potential|possible|may|might|could|would|denied|denies|not|former|ended|terminated|expired|negotiat\w*|talks|seeking|plans?)\b/i;
function clause(a:SourceArticle,company:string,ticker:string,subject:string,ownership=false){
  // Do not use provider tags or loose co-occurrence as identity evidence.
  const issuer=escape(company),symbol=escape(ticker),target=escape(subject);
  const identity="(?:"+issuer+"\\s*\\(\\s*(?:NYSE|NASDAQ|AMEX)\\s*:\\s*"+symbol+"\\s*\\))";
  const pattern=ownership
    ?new RegExp("\\b"+target+"\\s+(?:is\\s+)?(?:a wholly owned subsidiary of|owned by)\\s+"+identity,"i")
    :new RegExp("\\b"+identity+"\\s+(?:announces|announced|signs|signed|enters into|entered into)\\s+(?:a\\s+|an\\s+|its\\s+)?(?:sponsorship|endorsement|partnership|commercial partnership|broadcasting agreement|licensing agreement)(?:\\s+(?:agreement|deal))?\\s+with\\s+"+target+"\\b","i");
  for(const part of clean(text(a)).split(/(?<=[.!?])\s+|[;\n]/)){
    if(!caution.test(part)&&pattern.test(part))return part;
  }
  return null;
}
export function verifyDirectAnnouncement(input:{article:SourceArticle;articles:SourceArticle[];company:string;ticker:string;date:string;observedDate:string}){
  const {article,articles,company,ticker,date,observedDate}=input;
  if(!company||!isCalendarDate(date)||!isCalendarDate(observedDate)||observedDate<date||!snapshot(article,date))return null;
  // Independently corroborate the same named counterparty and explicit issuer/ticker clause.
  const counterparty=clean(text(article)).match(/\b(?:sponsorship|endorsement|partnership|commercial partnership|broadcasting agreement|licensing agreement)(?:\s+(?:agreement|deal))?\s+with\s+([A-Z][A-Za-z0-9&'’-]*(?:\s+[A-Z][A-Za-z0-9&'’-]*){0,4})/);
  const subject=counterparty?.[1];if(!subject)return null;
  const first=clause(article,company,ticker,subject);if(!first)return null;
  const other=articles.find(a=>host(a)&&host(a)!==host(article)&&snapshot(a,date)&&(primary(a)||primary(article))&&clause(a,company,ticker,subject));
  if(!other)return null;
  return {subject,kind:"direct_issuer_announcement" as const,publicDate:date,observedDate,source:article.url,corroboratingSource:other.url,excerpt:first,corroboratingExcerpt:clause(other,company,ticker,subject)!};
}

/** Event-scoped ownership plus explicit participation; no brand mapping or perpetual ownership inference. */
export function verifyIndirectAnnouncement(input:{article:SourceArticle;articles:SourceArticle[];company:string;ticker:string;date:string;observedDate:string;brand:string}){
  const {article,articles,company,ticker,date,observedDate,brand}=input;
  if(!company||!brand||!isCalendarDate(date)||!isCalendarDate(observedDate)||observedDate<date||!snapshot(article,date))return null;
  const b=escape(brand);
  const participant=clean(text(article)).match(new RegExp("\\b([A-Z][A-Za-z'’-]+(?:\\s+[A-Z][A-Za-z'’-]+){1,3})\\s+(?:signs|signed)\\s+(?:a\\s+|an\\s+)?(?:sponsorship|endorsement)(?:\\s+(?:deal|agreement))?\\s+with\\s+"+b+"\\b"));
  if(!participant?.[1]||!clean(text(article)).split(/(?<=[.!?])\s+|[;\n]/).some(s=>s.includes(participant[0])&&!caution.test(s)))return null;
  const subject=participant[1];
  const exposure=new RegExp("\\b"+escape(subject)+"\\s+(?:signs|signed)\\s+(?:a\\s+|an\\s+)?(?:sponsorship|endorsement)(?:\\s+(?:deal|agreement))?\\s+with\\s+"+b+"\\b","i");
  const corroboration=articles.find(a=>host(a)&&host(a)!==host(article)&&snapshot(a,date)&&(primary(a)||primary(article))&&clean(text(a)).split(/(?<=[.!?])\s+|[;\n]/).some(s=>!caution.test(s)&&exposure.test(s)));
  const ownership=articles.find(a=>snapshot(a,date)&&primary(a)&&clause(a,company,ticker,brand,true));
  if(!corroboration||!ownership)return null;
  return {subject,brand,kind:"indirect_issuer_announcement" as const,publicDate:date,observedDate,source:article.url,corroboratingSource:corroboration.url,ownershipSource:ownership.url,excerpt:participant[0],ownershipExcerpt:clause(ownership,company,ticker,brand,true)!};
}
