// Menu structure and which saved versions each Research Lab view shows. Display only: nothing here grades or changes a result.
export const DEPARTMENTS=[['sports','Sports'],['byob','BYOB'],['short-term-spike','Short-Term'],['day-2-day','Day-2-Day (All-Market Intraday Profit)'],['long-term','Long-Term'],['popular','Popular'],['consumer-entertainment','Consumer & Entertainment']];
export const departmentOf=id=>id.replace(/-v\d+$/,'');
export const versionNumber=id=>Number(/-v(\d+)$/.exec(id)?.[1]??1);
export function parseRoute(hash){
  const [page,view]=String(hash??'').replace(/^#\/?/,'').split('/');
  if(page==='lab'){
    if(!view||view==='top')return {page:'lab',view:'top',title:'Top Performers'};
    const found=DEPARTMENTS.find(d=>d[0]===view);
    return found?{page:'lab',view,title:found[1]}:{page:'home',title:'Home'};
  }
  if(page==='events-calendar')return {page,title:'Events Calendar'};
  const pages={analyze:'Analyze Strategy',scoreboard:'Scoreboard','trade-log':'Trade Log','ai-engineer':'AI Engineer',alerts:'Alerts'};
  if(pages[page])return {page,title:pages[page]};
  if(page==='settings')return {page,title:'Settings'};
  return {page:'home',title:'Home'};
}
export const evidenceFor=(id,standings)=>standings?.departments?.find(d=>d.id===departmentOf(id))?.versions?.find(v=>v.id===id);
const value=n=>typeof n==='number'&&!Number.isNaN(n)?n:-Infinity;
/** Display order only: checked forecasts, evidence size, consistency; unmeasured versions use separate profitability measures. */
export function compareVersions(a,b){
  const accuracy=v=>v?.predictiveAccuracy?.scored>0?value(v.predictiveAccuracy.ratePct):-Infinity;
  const cmp=(x,y)=>x===y?0:x>y?-1:1;
  const aa=accuracy(a),ba=accuracy(b);
  return cmp(aa,ba)||(aa!==-Infinity?cmp(value(a.predictiveAccuracy.scored),value(b.predictiveAccuracy.scored)):0)
    ||cmp(value(a?.consistency?.ratePct),value(b?.consistency?.ratePct))
    ||cmp(value(a?.profitFactor),value(b?.profitFactor))||cmp(value(a?.winRatePct),value(b?.winRatePct))||cmp(value(a?.averageTradePct),value(b?.averageTradePct))
    ||(aa===-Infinity?cmp(value(a?.closedTrades),value(b?.closedTrades)):0);
}
/** Every version stays visible. The main view uses the very same ordering as each department. */
export function cardsFor(route,list,standings){
  const versions=id=>list.filter(w=>departmentOf(w.id)===id).sort((a,b)=>compareVersions(evidenceFor(a.id,standings),evidenceFor(b.id,standings))||versionNumber(a.id)-versionNumber(b.id));
  if(route.view!=='top')return versions(route.view);
  return DEPARTMENTS.flatMap(([id])=>{
    const saved=versions(id),pick=saved[0];
    return pick?[{...pick,topOf:saved.length}]:[];
  });
}
const signed=n=>`${n>0?'+':''}${Number(n).toFixed(2)}%`;
const share=n=>`${Number(n).toFixed(1)}%`;
const count=(n,word)=>`${Number(n).toLocaleString('en-US')} ${word}${n===1?'':'s'}`;
const winRate=m=>m?.winRatePct==null?null:`${share(m.winRatePct)} of ${count(m.closedTrades,'finished trade')} (likely range ${share(m.winRateLowPct)} to ${share(m.winRateHighPct)})`;
/**
 * Plain words for where a version stands on the shared rules; null when no standing was saved for it.
 * Win rate, profit and predictive accuracy are separate rows: a win rate is never shown as accuracy, and no combined percentage is made.
 */
export function standingFor(id,standings){
  const v=standings?.departments?.find(d=>d.id===departmentOf(id))?.versions?.find(x=>x.id===id);
  if(!v)return null;
  const early=v.stage==='early'||v.stage==='no_trades';
  const label=early?'Early results: too few finished trades for a preliminary grade':({fails_profit_check:'Does not pass the profit check',profitable_not_top_of_peers:'Passes the profit check; not in the top fifth of formulas',passes_history_awaiting_unseen:'Passes both checks on saved history; awaiting unseen results',passes_on_unseen_provisional:'Passes on unseen results so far (provisional, not proof)'}[v.verdict]??'Not graded');
  const why={not_enough_trades:'there are too few finished trades for a preliminary grade',net_return_not_positive:'the average trade lost money',below_holding_period_hurdle:'the average trade did not clear the starting minimum for its holding time',profit_factor_not_above_one:'losses outweighed gains',pl_curve_not_positive:'the combined P&L lost money'};
  const rows=[['Win rate',winRate(v)??'No finished trades yet']];
  rows.push(['Consistency',v.consistency?.periods?`${share(v.consistency.ratePct)} of ${count(v.consistency.periods,'completed month')} had positive average finished-trade returns. Not predictive accuracy.`:'Not measured: no completed monthly evaluation periods']);
  if(v.averageTradePct!=null&&v.hurdlePct!=null)rows.push(['Average trade',`${signed(v.averageTradePct)} over ${Number(v.averageSessions).toFixed(1)} sessions (starting minimum ${signed(v.hurdlePct)})`]);
  const a=v.predictiveAccuracy;
  rows.push(['Predictive accuracy',a?.scored?`Target reached in ${share(a.ratePct)} of ${count(a.scored,'checked forecast')} (likely range ${share(a.lowPct)} to ${share(a.highPct)})${a.directionPct==null?'':`; direction right in ${share(a.directionPct)}`}${a.averageErrorPp==null?'':`; off by ${Number(a.averageErrorPp).toFixed(1)} points on average`}`:a?`${count(a.forecasts,'forecast')} stated; none checked yet`:'Not measured: this version states no forecast target yet']);
  const u=v.unseen,since=v.frozenOn?` since ${v.frozenOn}`:'';
  rows.push(['Unseen results',u?.closedTrades?`${winRate(u)}; average trade ${signed(u.averageTradePct)}. ${u.stage==='preliminary'?'Preliminary, not proof':'Early: still collecting'}${u.openTrades?`; ${count(u.openTrades,'trade')} still open`:''}`:`None finished yet${since}${u?.openTrades?`; ${count(u.openTrades,'trade')} still open`:''}`]);
  const parts=[];
  if(v.failed?.length)parts.push(`Not passed because ${v.failed.map(f=>why[f]??f).join(' and ')}.`);
  if(v.stocksKept!=null){
    parts.push(`Keeps ${count(v.stocksKept,'stock')} where it has made money and no other version has matched it on stronger unseen evidence.`);
    parts.push(v.strongerStocks||v.preliminaryStocks?`${v.strongerStocks??0} of those rest on 30 or more unseen results and ${v.preliminaryStocks??0} on a preliminary 5 to 29; the rest are saved-history results.`:'These are saved-history results the formula was built on, not unseen evidence.');
  }
  parts.push('Every figure is provisional, and nothing here stops a stock being researched.');
  return {label,rows,detail:parts.join(' ')};
}
