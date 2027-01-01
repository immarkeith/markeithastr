import { budgetAllows, normalizeArticle } from './policy.js';
import type { Article } from './policy.js';
export type NewsResult={status:string;requests:number;received:number;saved:number;failure_reason:string|null};
export async function collectNews(start:string,end:string, headers:Record<string,string>, save:(a:Article[])=>Promise<number>, call:typeof fetch=fetch):Promise<NewsResult>{
  const result:NewsResult={status:'complete_response',requests:0,received:0,saved:0,failure_reason:null};let token='',remaining:number|null=null;const seen=new Set<string>();
  try{for(;;){if(!budgetAllows(result.requests,remaining)){result.status='possibly_truncated';break;}
    const url=new URL('https://data.alpaca.markets/v1beta1/news');url.search=new URLSearchParams({start,end,sort:'asc',limit:'50',include_content:'false',...(token?{page_token:token}:{})}).toString();
    result.requests++;const r=await call(url,{headers,redirect:'error',signal:AbortSignal.timeout(25000)});
    if(!r.ok){result.status='http_error';result.failure_reason=`Alpaca News HTTP ${r.status}`;break;}
    const raw=r.headers.get('x-ratelimit-remaining');remaining=raw!==null&&/^\d+$/.test(raw)?Number(raw):null;
    const body=await r.json() as {news?:Record<string,unknown>[];next_page_token?:unknown};if(!Array.isArray(body.news))throw Error('Invalid news response');
    result.received+=body.news.length;const articles:Article[]=[];for(const row of body.news){const a=normalizeArticle(row);if(!a||a.published_at<start||a.published_at>end)throw Error('Invalid or out-of-range article');articles.push(a);}result.saved+=await save(articles);
    if(!body.next_page_token)break;if(typeof body.next_page_token!=='string'||seen.has(body.next_page_token))throw Error('Repeated or invalid news page token');token=body.next_page_token;seen.add(token);
  }}catch{result.status='failed';result.failure_reason='News request or evidence save failed';}return result;
}
