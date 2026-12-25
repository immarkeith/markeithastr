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
 it('never calls saved-history results validated',()=>{
  const s=standingFor('byob',{departments:[{id:'byob',versions:[{id:'byob',verdict:'fails_profit_check',failed:['pl_curve_not_positive'],averageTradePct:0.3,hurdlePct:0.04,averageSessions:1,stocksKept:2,validatedStocks:0}]}]});
  expect(s.label).toBe('Does not pass the profit check');expect(s.detail).toContain('the combined P&L lost money');expect(s.detail).toContain('not validated predictions');
  expect(standingFor('byob',null)).toBeNull();
 });
});
