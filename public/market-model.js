const zone = 'America/New_York';
export function easternDate(now) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export function sessionInstant(date,time) {
  const [y,m,d] = date.split('-').map(Number), [h,min] = time.split(':').map(Number);
  const intended = Date.UTC(y,m-1,d,h,min);
  let guess = intended;
  for(let i=0;i<2;i++) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date(guess)).map(p=>[p.type,p.value]));
    guess = intended - (Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second)-guess);
  }
  return guess;
}
export function marketSchedule(sessions,now=new Date()) {
  const today = easternDate(now), t = now.getTime();
  const calendar = sessions.filter(s=>/^\d{4}-\d{2}-\d{2}$/.test(s.date)&&/^\d{2}:\d{2}$/.test(s.open)&&/^\d{2}:\d{2}$/.test(s.close)).sort((a,b)=>a.date.localeCompare(b.date));
  // Never extrapolate weekdays or holidays beyond the confirmed calendar horizon.
  if (!calendar.length || today > calendar.at(-1).date || today < calendar[0].date) return {status:'Calendar unavailable',next:null,kind:null};
  const session = calendar.find(s=>s.date===today);
  const candidates=[];
  let status='Market closed';
  if(session) {
    const open=sessionInstant(today,session.open), close=sessionInstant(today,session.close);
    if(t<open) status='Pre-open'; else if(t<close) status='Market open';
    // First useful pull is 15 minutes after the open; at 9:30 no completed bar exists.
    for(let pull=open+900000;pull<=close+45*60000;pull+=900000) {
      const utcHour=new Date(pull).getUTCHours();
      if(pull>t && utcHour>=13 && utcHour<=21) candidates.push({time:pull,kind:pull>close?'Post-close verification':'15-minute collection'});
    }
    // Actual configured daily jobs: Vercel 21:30 UTC, GitHub backup 22:30 UTC.
    for(const hour of [21,22]) { const time=Date.parse(`${today}T${hour}:30:00Z`); if(time>t && time>=close+900000) candidates.push({time,kind:hour===21?'Daily collection':'Daily backup'}); }
  }
  const nextSession=calendar.find(s=>s.date>today);
  if(nextSession) candidates.push({time:sessionInstant(nextSession.date,nextSession.open)+900000,kind:'15-minute collection'});
  candidates.sort((a,b)=>a.time-b.time);
  return {status,next:candidates[0]?.time??null,kind:candidates[0]?.kind??null};
}
export function collectionMetrics(collections) {
  const valid=collections.filter(c=>['intraday','daily'].includes(c.source)&&Number.isFinite(Date.parse(c.completed_at)));
  const last=[...valid].sort((a,b)=>b.completed_at.localeCompare(a.completed_at))[0];
  const intraday=valid.filter(c=>c.source==='intraday').sort((a,b)=>b.completed_at.localeCompare(a.completed_at))[0];
  return {last:last?.completed_at??null,intraday:intraday??null};
}
export function formatET(value,seconds=false) {
  return new Intl.DateTimeFormat('en-US',{timeZone:zone,month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',...(seconds?{second:'2-digit'}:{})}).format(new Date(value))+' ET';
}
/** Shapes rows read straight from the public collection summary into the banner feed; the newest row carries the confirmed calendar. */
export function statusFromRows(rows,now=new Date()) {
  if(!Array.isArray(rows)) throw new Error('Invalid collection summary');
  const valid=rows.filter(r=>r&&['intraday','daily'].includes(r.source)&&Number.isFinite(Date.parse(r.completed_at)));
  const newest=[...valid].sort((a,b)=>Date.parse(b.completed_at)-Date.parse(a.completed_at))[0];
  return {generatedAt:now.toISOString(),collections:valid.map(({sessions,...row})=>row),sessions:Array.isArray(newest?.sessions)?newest.sessions:[]};
}
/** Address and public headers for a direct read; null until the owner's public database details are filled in. */
export function liveRequest(config) {
  const url=typeof config?.url==='string'?config.url.trim().replace(/\/+$/,''):'', key=typeof config?.publishableKey==='string'?config.publishableKey.trim():'';
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!key||/service_role|^sb_secret_/.test(key)) return null;
  return {url:`${url}/rest/v1/collection_status?select=source,completed_at,session_date,bars_pulled,bars_qualified,scanned_stocks,qualified_stocks,sessions`,headers:{apikey:key,Authorization:`Bearer ${key}`}};
}
