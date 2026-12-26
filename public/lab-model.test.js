import {describe,it,expect} from 'vitest';
import {parseRoute,cardsFor,standingFor} from './lab-model.js';
const list=[{id:'sports'},{id:'byob-v2'},{id:'byob'},{id:'popular'}];
describe('Research Lab menu views',()=>{
 it('opens an empty Home by default and for unknown addresses',()=>{expect(parseRoute('').page).toBe('home');expect(parseRoute('#top').page).toBe('home');expect(parseRoute('#/lab/unknown').page).toBe('home');});
 it('routes Research Lab to Top Performers or one department',()=>{expect(parseRoute('#/lab')).toMatchObject({page:'lab',view:'top'});expect(parseRoute('#/lab/sports')).toMatchObject({page:'lab',view:'sports',title:'Sports'});expect(parseRoute('#/analyze').page).toBe('analyze');expect(parseRoute('#/settings').page).toBe('settings');});
 it('shows every saved version of one department only',()=>{expect(cardsFor(parseRoute('#/lab/byob'),list,null).map(w=>w.id)).toEqual(['byob','byob-v2']);expect(cardsFor(parseRoute('#/lab/sports'),list,null).map(w=>w.id)).toEqual(['sports']);});
 it('shows one best version per department on Top Performers',()=>{
  const cards=cardsFor(parseRoute('#/lab/top'),list,{departments:[{id:'byob',top:'byob-v2'}]});
  expect(cards.map(w=>w.id)).toEqual(['sports','byob-v2','popular']);expect(cards[1].topOf).toBe(2);
  expect(cardsFor(parseRoute('#/lab/top'),list,null).map(w=>w.id)).toEqual(['sports','byob','popular']);
 });
 it('shows win rate, profit and predictive accuracy as separate rows and never calls a win rate accuracy',()=>{
  const version={id:'byob',verdict:'fails_profit_check',stage:'preliminary',failed:['pl_curve_not_positive'],closedTrades:308,winRatePct:39.61,winRateLowPct:34.3,winRateHighPct:45.2,averageTradePct:0.3,hurdlePct:0.04,averageSessions:1,frozenOn:'2026-12-08',predictiveAccuracy:null,unseen:{closedTrades:0,openTrades:2},stocksKept:2,preliminaryStocks:0,strongerStocks:0};
  const s=standingFor('byob',{departments:[{id:'byob',versions:[version]}]}),row=name=>s.rows.find(r=>r[0]===name)[1];
  expect(s.label).toBe('Does not pass the profit check');expect(s.detail).toContain('the combined P&L lost money');expect(s.detail).toContain('not unseen evidence');
  expect(row('Win rate')).toBe('39.6% of 308 finished trades (likely range 34.3% to 45.2%)');
  expect(row('Predictive accuracy')).toBe('Not measured: this version states no forecast target yet');
  expect(row('Unseen results')).toBe('None finished yet since 2026-12-08; 2 trades still open');
  expect(JSON.stringify(s)).not.toMatch(/reliab|validated/i);
  expect(standingFor('byob',null)).toBeNull();
 });
 it('labels a handful of unseen results as early and thirty as preliminary, never as proof',()=>{
  const make=(unseen,extra={})=>standingFor('byob',{departments:[{id:'byob',versions:[{id:'byob',verdict:'passes_history_awaiting_unseen',stage:'preliminary',failed:[],closedTrades:308,winRatePct:60,winRateLowPct:54,winRateHighPct:65,averageTradePct:1,hurdlePct:0.04,averageSessions:5,unseen,stocksKept:9,preliminaryStocks:1,strongerStocks:0,...extra}]}]});
  const text=s=>s.rows.find(r=>r[0]==='Unseen results')[1];
  expect(text(make({closedTrades:5,stage:'early',winRatePct:100,winRateLowPct:56.6,winRateHighPct:100,averageTradePct:2,openTrades:0}))).toBe('100.0% of 5 finished trades (likely range 56.6% to 100.0%); average trade +2.00%. Early: still collecting');
  expect(text(make({closedTrades:30,stage:'preliminary',winRatePct:60,winRateLowPct:42.3,winRateHighPct:75.4,averageTradePct:1,openTrades:0}))).toContain('Preliminary, not proof');
  expect(make({closedTrades:0},{verdict:'passes_on_unseen_provisional'}).label).toContain('provisional, not proof');
  expect(make({closedTrades:0},{stage:'early',verdict:'fails_profit_check'}).label).toContain('Early results');
  expect(make({closedTrades:0},{predictiveAccuracy:{forecasts:40,scored:32,ratePct:62.5,lowPct:45.3,highPct:77.1,directionPct:75,averageErrorPp:3.25}}).rows.find(r=>r[0]==='Predictive accuracy')[1]).toBe('Target reached in 62.5% of 32 checked forecasts (likely range 45.3% to 77.1%); direction right in 75.0%; off by 3.3 points on average');
  expect(parseRoute('#/lab/day-2-day').title).toBe('Day-2-Day (All-Market Intraday Profit)');
 });
});
