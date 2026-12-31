import {mountSelfCheck} from './self-check.js';
import {selectRange,periodSeries} from './graph-model.js';
import {holdLabel} from './researcher-display.js';
import {parseRoute,cardsFor,standingFor,departmentOf} from './lab-model.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=n=>n==null?'—':`${Number(n)>0?'+':''}${Number(n).toFixed(2)}%`;
async function load(path){const r=await fetch(path,{cache:'no-store'});if(!r.ok)throw Error('Saved results unavailable');return r.json();}
function mount(who,data,root,standing){
  let range='All',start='',finish='',points=[],geometry;
  const $=name=>root.querySelector(`[data-field="${name}"]`), m=data.metrics, hold=holdLabel(who,data);
  root.innerHTML=`<header><h2>${esc(who.name)}</h2><button data-field="info" aria-label="${esc(who.name)} information">ⓘ</button></header>${who.topOf?`<span class="experimental top">${who.topOf>1?`Department lead · ${who.topOf} co-researchers`:'Department lead · 1 co-researcher'}</span> `:''}${who.id.endsWith('-v2')?'<span class="experimental">Experimental · V2 candidate</span>':''}<div class="performance"><strong data-field="return"></strong><span data-field="dates"></span></div><div class="chart-wrap"><svg data-field="chart" role="img" aria-label="${esc(who.name)} net P&L"></svg><div data-field="tooltip" class="tooltip" hidden></div></div><div class="ranges" role="group" aria-label="${esc(who.name)} date range">${['Today','1W','1M','3M','YTD','1Y','All'].map(r=>`<button data-range="${r}" aria-pressed="${r===range}">${r==='Today'?'1D':r==='All'?'ALL':r}</button>`).join('')}</div><details class="custom-range"><summary>Custom</summary><div class="custom-body"><div class="shortcuts">${['3 Days','2 Weeks','6 Months','9 Months','5 Years'].map(r=>`<button data-shortcut="${r}">${r}</button>`).join('')}</div><div class="date-inputs"><label>Start date<input data-field="start" type="date" min="${esc(data.points[0]?.date)}" max="${esc(data.asOf)}"></label><label>End date<input data-field="end" type="date" min="${esc(data.points[0]?.date)}" max="${esc(data.asOf)}"></label></div><p data-field="range-error" role="status" class="muted"></p></div></details><dialog data-field="dialog" aria-label="${esc(who.name)} information"><div class="dialog-heading"><h2>${esc(who.name)}</h2><button data-field="close" aria-label="Close information">✕</button></div><p class="muted">${esc(who.notes[0])}</p><div class="detail-row"><span>Suggested Hold Time</span><strong>${esc(hold.text)}</strong></div><p class="muted">${esc(hold.note)}</p><div class="detail-row"><span>Average Win</span><strong class="positive">${pct(m.average_win_pct)}</strong></div><div class="detail-row"><span>Average Loss</span><strong class="negative">${pct(m.average_loss_pct)}</strong></div><div class="detail-row"><span>Formula Version</span><strong>${esc(data.methodology)}<br>${who.savedVersions} saved version${who.savedVersions===1?'':'s'}</strong></div><div data-field="standing">${standing?`<div class="detail-row"><span>Standing</span><strong>${esc(standing.label)}</strong></div>${standing.rows.map(r=>`<div class="detail-row"><span>${esc(r[0])}</span><strong>${esc(r[1])}</strong></div>`).join('')}<p class="muted">${esc(standing.detail)}</p>`:''}</div><div class="detail-row"><span>Stocks Monitored</span><strong>Not recorded</strong></div><div class="detail-row"><span>Stocks Monitoring</span><strong>Not recorded</strong></div><p class="muted">Saved results through ${esc(data.asOf)}. Historical trades do not establish all-time scan coverage or current monitoring.</p>${who.notes.slice(1).map(n=>`<p class="muted">${esc(n)}</p>`).join('')}</dialog>`;
  function draw(){
    const svg=$('chart'),w=Math.max(280,svg.clientWidth),h=svg.clientHeight;svg.setAttribute('viewBox',`0 0 ${w} ${h}`);if(!points.length){svg.innerHTML='';return;}
    const l=48,r=w-12,t=15,b=h-20;let low=Math.floor(Math.min(-5,...points.map(p=>p.periodPct))/10)*10,high=Math.ceil(Math.max(5,...points.map(p=>p.periodPct))/10)*10;
    const x=i=>l+(points.length===1?.5:i/(points.length-1))*(r-l),y=v=>b-(v-low)/(high-low)*(b-t);geometry={l,r};
    let html='';for(let i=0;i<3;i++){const v=low+(high-low)*i/2;html+=`<text class="axis" x="${l-8}" y="${y(v)+4}" text-anchor="end">${v>0?'+':''}${v.toFixed(0)}%</text>`;}
    html+=`<line class="zero" x1="${l}" x2="${r}" y1="${y(0)}" y2="${y(0)}"/>`;
    html+=`<path class="line" d="${points.map((p,i)=>`${i?'L':'M'}${x(i)},${y(p.periodPct)}`).join(' ')}"/>`;
    if(points.length===1)html+=`<circle cx="${x(0)}" cy="${y(points[0].periodPct)}" r="4" fill="var(--curve)"/>`;svg.innerHTML=html;
  }
  function update(){points=periodSeries(data.points,selectRange(data.points,range==='All'?'ALL':range,start,finish));const end=points.at(-1);$('return').textContent=pct(end?.periodPct);$('return').className=end?.periodPct>=0?'positive':'negative';root.style.setProperty('--curve',end?.periodPct>=0?'var(--positive)':'var(--negative)');$('dates').textContent=points.length?`(${range==='Today'?'Latest saved session · ':''}${points[0].date}${points[0].date===end.date?'':` – ${end.date}`})`:'(No saved sessions)';root.querySelectorAll('[data-range]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.range===range)));$('tooltip').hidden=true;draw();}
  root.querySelectorAll('[data-range]').forEach(b=>b.addEventListener('click',()=>{range=b.dataset.range;update();}));
  function applyDates(){start=$('start').value;finish=$('end').value;if(start&&finish&&start>finish){$('range-error').textContent='Start date must be on or before end date.';return;}$('range-error').textContent='';range='CUSTOM';update();}
  $('start').addEventListener('change',applyDates);$('end').addEventListener('change',applyDates);
  root.querySelectorAll('[data-shortcut]').forEach(b=>b.addEventListener('click',()=>{const d=new Date(data.asOf+'T12:00:00Z'),label=b.dataset.shortcut;if(label==='3 Days'||label==='2 Weeks')d.setUTCDate(d.getUTCDate()-(label==='3 Days'?2:13));else d.setUTCMonth(d.getUTCMonth()-({'6 Months':6,'9 Months':9,'5 Years':60}[label]));$('start').value=d.toISOString().slice(0,10);$('end').value=data.asOf;applyDates();}));
  $('info').addEventListener('click',()=>{$('dialog').showModal();});$('close').addEventListener('click',()=>{$('dialog').close();});
  $('chart').addEventListener('pointermove',e=>{if(!geometry)return;const i=Math.max(0,Math.min(points.length-1,Math.round((e.clientX-$('chart').getBoundingClientRect().left-geometry.l)/(geometry.r-geometry.l)*(points.length-1)))),p=points[i];if(p){$('tooltip').textContent=`${p.date} · ${pct(p.periodPct)}`;$('tooltip').hidden=false;}});$('chart').addEventListener('pointerleave',()=>{$('tooltip').hidden=true;});const observer=new ResizeObserver(draw);observer.observe($('chart'));update();
  return {dispose:()=>observer.disconnect(),evidence:s=>{$('standing').innerHTML=s?`<div class="detail-row"><span>Standing</span><strong>${esc(s.label)}</strong></div>${s.rows.map(r=>`<div class="detail-row"><span>${esc(r[0])}</span><strong>${esc(r[1])}</strong></div>`).join('')}<p class="muted">${esc(s.detail)}</p>`:'';}};
}
const menu=document.getElementById('site-menu'),toggle=document.getElementById('menu-toggle');
function closeMenu(){menu.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Open navigation');}
toggle.addEventListener('click',()=>{menu.hidden=!menu.hidden;toggle.setAttribute('aria-expanded',String(!menu.hidden));toggle.setAttribute('aria-label',menu.hidden?'Open navigation':'Close navigation');});
const labToggle=document.getElementById('lab-toggle'),labLinks=document.getElementById('lab-links');
function setLab(open){labLinks.hidden=!open;labToggle.setAttribute('aria-expanded',String(open));}
labToggle.addEventListener('click',()=>setLab(labLinks.hidden));
menu.addEventListener('click',e=>{if(e.target.closest('a'))closeMenu();});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){closeMenu();toggle.focus();}});document.addEventListener('click',e=>{if(!e.target.closest('.site-shell'))closeMenu();});
const back=document.getElementById('back-top');window.addEventListener('scroll',()=>{back.hidden=window.scrollY<350;},{passive:true});back.addEventListener('click',()=>window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));
const notes={};
const settingsPanel=document.createElement('section');
settingsPanel.id='settings-panel';settingsPanel.hidden=true;settingsPanel.setAttribute('aria-label','Settings');
settingsPanel.innerHTML=`
<section class="researcher-card"><h2>Notifications</h2><p>Choose which phone alerts you want to receive.</p><fieldset><legend>Alert preferences on this device</legend><label><input type="checkbox" data-pref="enabled"> Enable phone alerts</label><br><label><input type="checkbox" data-pref="warnings"> System warnings and recommendations</label><br><label><input type="checkbox" data-pref="audit"> Audit and repair results</label><br><label><input type="checkbox" data-pref="action"> Action required</label></fieldset><p><button type="button" disabled>Send test phone alert</button></p><p class="muted" role="status" id="settings-pref-status">Phone delivery is not connected. Preferences are local only.</p></section>
<section class="researcher-card"><h2>System Warnings and Recommendations</h2><p>Storage, missing data, security and recurring problems, with suggested improvements.</p><p class="muted">Live warning status is not connected; no system health conclusion is available.</p></section>
<section class="astr-self-check"><div class="sc-head"><h2>Self-check</h2><button id="sc-run" type="button">Run check now</button></div><p class="sc-muted">Runs by itself every 15 minutes while the market is open (hourly otherwise): checks saved market reference prices and records verified automatic collection repairs. Full-market and researcher audits are separate.</p><div id="sc-result" aria-live="polite"><p class="sc-muted">Loading checks…</p></div><div class="sc-history"><h3>Recent checks</h3><ul id="sc-recent"></ul></div></section>
<section class="researcher-card"><h2>Action Required</h2><p>Issues ASTR cannot resolve, their urgency, and the steps you need to take.</p><p class="muted">Action status is not connected; unresolved issues cannot be assessed here.</p></section>`;
document.getElementById('top').append(settingsPanel);
const refreshSelfCheck=mountSelfCheck(settingsPanel);
for(const input of settingsPanel.querySelectorAll('[data-pref]')){
  const key='astr.settings.notifications.'+input.dataset.pref;
  try{input.checked=localStorage.getItem(key)==='true';}catch{}
  input.addEventListener('change',()=>{try{localStorage.setItem(key,String(input.checked));}catch{document.getElementById('settings-pref-status').textContent='Preferences could not be saved on this device. Phone delivery is not connected.';}});
}
const saved=new Map(),cached=path=>{if(!saved.has(path))saved.set(path,load(path).catch(e=>{saved.delete(path);throw e;}));return saved.get(path);};
let shown=0, currentList=[], fingerprint='', refreshing=false;
const mounted=new Map();
function clearCards(){for(const v of mounted.values())v.dispose();mounted.clear();}
async function show(){
  const route=parseRoute(location.hash),turn=++shown,lab=route.page==='lab',box=document.getElementById('researchers'),loading=document.getElementById('loading');
  document.title=`ASTR · ${lab?`Research Lab · ${route.title}`:route.title}`;
  document.getElementById('page-title').textContent=route.title;document.getElementById('page-section').hidden=!lab;
  document.getElementById('page-note').textContent=notes[route.page]??'';document.getElementById('lab').hidden=!lab;document.getElementById('events-calendar').hidden=route.page!=='events-calendar';settingsPanel.hidden=route.page!=='settings';if(!settingsPanel.hidden)void refreshSelfCheck();
  menu.querySelectorAll('a').forEach(a=>{const on=a.getAttribute('href')===`#/${lab?`lab/${route.view}`:route.page}`;if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  setLab(lab);clearCards();box.replaceChildren();window.scrollTo(0,0);
  if(!lab)return;
  loading.hidden=false;loading.textContent='Loading saved results…';
  try{
    const list=await cached('/data/researchers.json'),standings=await load('/data/departments.json').catch(()=>null);
    if(turn!==shown)return;
    currentList=list;fingerprint=JSON.stringify(standings);
    const cards=cardsFor(route,list,standings);
    const summary=document.getElementById('version-summary');summary.hidden=route.view==='top';summary.textContent=`${cards.length} formula version${cards.length===1?'':'s'} · Co-researchers`;
    document.getElementById('evaluation-status').textContent=standings?'Latest published evaluations · Checks for new results every 5 seconds':'Evaluation evidence unavailable · All saved versions remain visible';
    await Promise.all(cards.map(async who=>{
      const root=document.createElement('section');root.className='researcher-card';root.id=who.id;root.setAttribute('aria-label',who.name);box.append(root);
      const card={...who,savedVersions:list.filter(v=>departmentOf(v.id)===departmentOf(who.id)).length};
      try{const data=await cached(who.baseline);if(turn===shown)mounted.set(who.id,mount(card,data,root,standingFor(who.id,standings)));}catch{root.innerHTML=`<h2>${esc(who.name)}</h2><p role="alert">Saved results unavailable. Reload to try again.</p>`;}
    }));
    if(turn===shown)loading.hidden=true;
  }catch{if(turn===shown)loading.textContent='Saved results unavailable. Reload to try again.';}
}

// Reorder existing cards, not their graph controls. Published snapshots are read without a browser cache.
async function refreshEvaluations(){
  if(refreshing||document.hidden||parseRoute(location.hash).page!=='lab')return;
  refreshing=true;const turn=shown;
  try{
    const next=await load('/data/departments.json'),text=JSON.stringify(next);
    if(turn!==shown||text===fingerprint)return;
    const route=parseRoute(location.hash),box=document.getElementById('researchers');
    const cards=cardsFor(route,currentList,next),wanted=new Set(cards.map(c=>c.id));
    for(const [id,controller] of mounted)if(!wanted.has(id)){controller.dispose();document.getElementById(id)?.remove();mounted.delete(id);}
    for(const who of cards){
      let root=document.getElementById(who.id);
      if(!root){
        const data=await cached(who.baseline);if(turn!==shown)return;
        root=document.createElement('section');root.className='researcher-card';root.id=who.id;root.setAttribute('aria-label',who.name);
        mounted.set(who.id,mount({...who,savedVersions:currentList.filter(v=>departmentOf(v.id)===departmentOf(who.id)).length},data,root,standingFor(who.id,next)));
      }else mounted.get(who.id)?.evidence(standingFor(who.id,next));
      box.append(root);
    }
    fingerprint=text;
    document.getElementById('evaluation-status').textContent='New published evaluation received · Co-researcher order updated';
  }catch{document.getElementById('evaluation-status').textContent='New evaluations unavailable · Keeping the last received results';}
  finally{refreshing=false;}
}
window.addEventListener('astr:evaluation-completed',refreshEvaluations);
window.addEventListener('focus',refreshEvaluations);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshEvaluations();});
setInterval(refreshEvaluations,5000);

window.addEventListener('hashchange',show);show();
// The historical ASTR banner is a local static asset, bound in index.html.
