import { describe, expect, it } from "vitest";
import { verifyDirectAnnouncement, verifyIndirectAnnouncement, type SourceArticle } from "./source-verification";
const date="2025-01-10";
const article=(url:string,title:string,revision:string|null=date+"T15:00:00Z"):SourceArticle=>({provider:"alpaca",url,title,excerpt:"",published:date+"T12:00:00Z",revised:revision});
const a=article("https://nba.com/a","Example Issuer (NYSE: XYZ) signs a sponsorship agreement with Example League");
const b=article("https://news.example/b",a.title);
const common={company:"Example Issuer",ticker:"XYZ",date,observedDate:date};
describe("source evidence gates (synthetic unit fixtures only)",()=>{
  it("requires explicit ticker and corroboration by different domains including primary source",()=>{
    expect(verifyDirectAnnouncement({...common,article:a,articles:[a,b]})?.kind).toBe("direct_issuer_announcement");
    expect(verifyDirectAnnouncement({...common,article:a,articles:[a] })).toBeNull();
    expect(verifyDirectAnnouncement({...common,article:a,articles:[a,{...b,revised:null}]})).toBeNull();
    expect(verifyDirectAnnouncement({...common,article:a,articles:[a,b],ticker:"OTHER"})).toBeNull();
  });
  it("does not backdate actual observation",()=>{
    expect(verifyDirectAnnouncement({...common,article:a,articles:[a,b],observedDate:"2025-01-15"})?.observedDate).toBe("2025-01-15");
  });
  it("requires dated primary ownership as well as independent athlete endorsement",()=>{
    const exposure=article("https://nba.com/c","Example Player signs an endorsement deal with Example Brand");
    const other=article("https://news.example/c",exposure.title);
    const owner=article("https://sec.gov/d","Example Brand is a wholly owned subsidiary of Example Issuer (NYSE: XYZ)");
    const input={...common,article:exposure,brand:"Example Brand",articles:[exposure,other,owner]};
    expect(verifyIndirectAnnouncement(input)?.ownershipSource).toBe(owner.url);
    expect(verifyIndirectAnnouncement({...input,articles:[exposure,other]})).toBeNull();
    expect(verifyIndirectAnnouncement({...input,articles:[exposure,other,{...owner,revised:"2025-01-11T12:00:00Z"}]})).toBeNull();
  });
});
