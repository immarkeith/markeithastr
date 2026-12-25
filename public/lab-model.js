// Menu structure and which saved versions each Research Lab view shows. Display only: nothing here grades or changes a result.
export const DEPARTMENTS=[['sports','Sports'],['byob','BYOB'],['short-term-spike','Short-Term'],['day-2-day','Day-2-Day'],['long-term','Long-Term'],['popular','Popular'],['consumer-entertainment','Consumer & Entertainment']];
export const departmentOf=id=>id.replace(/-v\d+$/,'');
export const versionNumber=id=>Number(/-v(\d+)$/.exec(id)?.[1]??1);
export function parseRoute(hash){
  const [page,view]=String(hash??'').replace(/^#\/?/,'').split('/');
  if(page==='lab'){
    if(!view||view==='top')return {page:'lab',view:'top',title:'Top Performers'};
    const found=DEPARTMENTS.find(d=>d[0]===view);
    return found?{page:'lab',view,title:found[1]}:{page:'home',title:'Home'};
  }
  if(page==='analyze')return {page,title:'Analyze'};
  if(page==='settings')return {page,title:'Settings'};
  return {page:'home',title:'Home'};
}
/** Top Performers: one version per department, the one the saved standings name, else its first saved version. A department view: every saved version. */
export function cardsFor(route,list,standings){
  const versions=id=>list.filter(w=>departmentOf(w.id)===id).sort((a,b)=>versionNumber(a.id)-versionNumber(b.id));
  if(route.view!=='top')return versions(route.view);
  return DEPARTMENTS.flatMap(([id])=>{
    const saved=versions(id),top=standings?.departments?.find(d=>d.id===id)?.top;
    const pick=saved.find(w=>w.id===top)??saved[0];
    return pick?[{...pick,topOf:saved.length}]:[];
  });
}
const signed=n=>`${n>0?'+':''}${Number(n).toFixed(2)}%`;
/** Plain words for where a version stands on the shared rules; null when no standing was saved for it. */
export function standingFor(id,standings){
  const v=standings?.departments?.find(d=>d.id===departmentOf(id))?.versions?.find(x=>x.id===id);
  if(!v)return null;
  const label={fails_profit_check:'Does not pass the profit check',profitable_not_top_of_peers:'Passes the profit check; not in the top fifth of formulas',passes_history_awaiting_unseen:'Passes both checks on saved history; awaiting unseen results',validated_on_unseen:'Validated on unseen results'}[v.verdict]??'Not graded';
  const why={not_enough_trades:'too few finished trades to grade',net_return_not_positive:'the average trade lost money',below_holding_period_hurdle:'the average trade did not clear the minimum for its holding time',profit_factor_not_above_one:'losses outweighed gains',pl_curve_not_positive:'the combined P&L lost money'};
  const parts=[];
  if(v.averageTradePct!=null&&v.hurdlePct!=null)parts.push(`Average trade ${signed(v.averageTradePct)} over ${Number(v.averageSessions).toFixed(1)} sessions; the minimum for that holding time is ${signed(v.hurdlePct)}.`);
  if(v.failed?.length)parts.push(`Not passed because ${v.failed.map(f=>why[f]??f).join(' and ')}.`);
  parts.push(`Keeps ${v.stocksKept} stock${v.stocksKept===1?'':'s'} where it has made money and nothing else has matched it on unseen results.`);
  parts.push(v.validatedStocks?`${v.validatedStocks} of those rest on unseen results.`:'These are saved-history results the formula was built on, not validated predictions.');
  return {label,detail:parts.join(' ')};
}
