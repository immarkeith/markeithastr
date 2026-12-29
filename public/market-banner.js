import {marketSchedule,collectionMetrics,formatET,statusFromRows,liveRequest} from './market-model.js';
const ticker=document.getElementById('market-track'), motionControl=document.getElementById('banner-motion');
const pauseButton=document.getElementById('ticker-pause');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let paused=reduced.matches, feed={collections:[],sessions:[]}, source='unavailable';
const number=v=>Number.isSafeInteger(v)&&v>=0?v.toLocaleString('en-US'):'Not recorded';
function set(id,text){const el=document.getElementById(id);if(el)el.textContent=text;}
function ageMinutes(){return feed.generatedAt?Math.max(0,Math.floor((Date.now()-Date.parse(feed.generatedAt))/60000)):0;}
function render() {
  const now=new Date(), schedule=marketSchedule(feed.sessions,now), metrics=collectionMetrics(feed.collections), row=metrics.intraday;
  const clock=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit',second:'2-digit'}).format(now)+' ET';
  const last=metrics.last?formatET(metrics.last,true)+(source==='live'?'':' (stale)'):'Not recorded';
  const next=schedule.next?formatET(schedule.next):'Calendar unavailable';
  set('collection-last',last);set('collection-next',next);set('collection-pulled',source==='live'?number(row?.bars_pulled):'Live status unavailable');set('collection-qualified',source==='live'?number(row?.bars_qualified):'Live status unavailable');
  set('collection-next-note',schedule.kind?`${schedule.kind} · scheduled, may be delayed`:'Awaiting confirmed exchange calendar');
  set('collection-source',source==='snapshot'?`Saved snapshot · ${formatET(feed.generatedAt)}`:source==='live'?`Checked ${ageMinutes()} min ago`:'Status unavailable');
  set('collection-pulled-note',row?`${row.session_date} · ${number(row.scanned_stocks)} stocks scanned`:'Awaiting a recorded market-wide pull');
  set('collection-qualified-note',row?`${row.session_date} · ${number(row.qualified_stocks)} unique stocks`:'One copy per stock and interval');
  const age=feed.generatedAt?Math.max(0,Math.floor((now-Date.parse(feed.generatedAt))/60000)):null;
  set('collection-note',`${row?`Bar counts for ${row.session_date}, cumulative for that session. `:'No recorded intraday collection summary yet. '}${source==='snapshot'?`Saved snapshot · ${formatET(feed.generatedAt)}. `:source==='live'?`Status checked ${age??0} min ago. `:'Live collection status unavailable. '}Times shown in Eastern Time.`);
  const items=[schedule.status,clock,`Last successful pull: ${last}`,`Bars pulled: ${number(row?.bars_pulled)}`,`Bars qualified: ${number(row?.bars_qualified)}`,`Next scheduled pull: ${next}`];
  // Two identical groups make a seamless loop; the second is hidden from assistive technology.
  [...ticker.children].forEach(group=>{
    const children=[...group.children];
    items.forEach((text,i)=>{if(children[i])children[i].textContent=text;});
    group.children[0]?.classList.toggle('is-open',schedule.status==='Market open');
  });
}
function motion(){ ticker.classList.toggle('is-paused',paused);motionControl.checked=!paused;pauseButton.textContent=paused?'▶':'Ⅱ';pauseButton.setAttribute('aria-label',paused?'Play market ticker':'Pause market ticker'); }
pauseButton.addEventListener('click',()=>{paused=!paused;motion();});
motionControl.addEventListener('change',()=>{paused=!motionControl.checked;motion();});
reduced.addEventListener('change',()=>{paused=reduced.matches;motion();});
const usable=data=>Array.isArray(data?.collections)&&Array.isArray(data?.sessions);
async function json(url,init={}){const r=await fetch(url,{cache:'no-store',...init});if(!r.ok)throw Error();return r.json();}
// Live sources in order: the site's own status address, then the database's public summary read directly.
async function live(){
  try {const data=await json('/api/market-data/status');if(usable(data))return data;} catch {}
  const request=liveRequest(await json('/data/live-source.json'));
  if(!request)throw Error();
  const direct=statusFromRows(await json(request.url,{headers:request.headers}));
  // The stored calendar travels with each recorded pull; until one exists, keep the saved confirmed calendar.
  if(!direct.sessions.length)try {const saved=await json('/data/sync-status.json');if(usable(saved))direct.sessions=saved.sessions;} catch {}
  return direct;
}
async function refresh(){
  try {feed=await live();source='live';}
  catch {if(source==='live')source='stale';if(source!=='stale')try {const data=await json('/data/sync-status.json');if(!usable(data))throw Error();feed=data;source='snapshot';}catch{source='unavailable';}}
  render();
}
motion();render();refresh();setInterval(render,1000);setInterval(refresh,60000);
