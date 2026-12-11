import { selectRange, plotValue, csvFor } from './graph-model.js';
const $ = id => document.getElementById(id);
const pct = value => value === null || value === undefined ? '—' : `${Number(value) > 0 ? '+' : ''}${Number(value).toFixed(2)}%`;
const unsignedPct = value => `${Number(value).toFixed(2)}%`;
const shortDate = date => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric', timeZone:'UTC' });
const escape = v => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function rows(id, values) { $(id).innerHTML = values.map(([label,value,cls='']) => `<div class="data-row"><span>${escape(label)}</span><strong class="${cls}">${escape(value)}</strong></div>`).join(''); }
let data, points = [], mode = 'return', range = 'ALL', selected = null, geometry;
function update() {
  points = selectRange(data.points, range, $('start-date').value, $('end-date').value);
  document.querySelectorAll('[data-range]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.range===range)));
  document.querySelectorAll('[data-mode]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.mode===mode)));
  document.querySelector('.custom-dates').hidden = range !== 'CUSTOM';
  $('date-error').textContent = range === 'CUSTOM' && $('start-date').value > $('end-date').value ? 'From date must precede To date.' : '';
  $('spy-toggle').disabled = mode === 'drawdown'; $('gross-toggle').disabled = mode === 'drawdown';
  $('session').max = String(Math.max(0,points.length-1)); $('session').disabled = !points.length;
  selected = null; $('tooltip').hidden = true;
  $('session').value = String(Math.max(0, points.length-1)); $('session-date').textContent = points.at(-1)?.date ?? '—';
  $('chart-basis').textContent = mode === 'return' ? 'Cumulative return since inception (%)' : 'Drawdown from prior peak (%)';
  $('visible-range').textContent = points.length ? `${shortDate(points[0].date)} — ${shortDate(points.at(-1).date)} · ${points.length.toLocaleString()} sessions` : 'No saved sessions';
  $('download').disabled = !points.length; draw();
}
function draw() {
  const svg = $('chart'), width = Math.max(300,svg.clientWidth), height = svg.clientHeight;
  svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
  svg.setAttribute('aria-label',mode === 'return' ? `Cumulative net P&L from ${points[0]?.date ?? 'no sessions'} to ${points.at(-1)?.date ?? 'no sessions'}, percentages since inception` : 'Historical drawdown from prior equity peak');
  $('empty').hidden = Boolean(points.length); if (!points.length) {svg.innerHTML = '';return;}
  const left = 46, right = width-15, top = 15, bottom = height-30;
  const series = ['net']; if (mode === 'return' && $('spy-toggle').checked) series.push('benchmark'); if (mode === 'return' && $('gross-toggle').checked) series.push('gross');
  const values = series.flatMap(s=>points.map(p=>plotValue(p,mode,s))).filter(v=>v!==null && Number.isFinite(v));
  let min = Math.min(0,...values), max = Math.max(0,...values); const padding = Math.max(5,(max-min)*.08); min-=padding; max+=padding;
  const x = i => left + (points.length===1 ? (right-left)/2 : i/(points.length-1)*(right-left));
  const y = value => bottom-(value-min)/(max-min)*(bottom-top);
  geometry = {left,right,top,bottom,x,y,width};
  let html = '';
  for(let i=0;i<=4;i++) {const value=min+(max-min)*i/4, yy=y(value);html+=`<line class="grid-line" x1="${left}" y1="${yy}" x2="${right}" y2="${yy}"/><text class="axis-label" text-anchor="end" x="${left-10}" y="${yy+3}">${value.toFixed(0)}%</text>`;}
  html+=`<line class="zero-line" x1="${left}" x2="${right}" y1="${y(0)}" y2="${y(0)}"/>`;
  const ticks = Math.min(width<500 ? 3 : 6,points.length);
  for(let t=0;t<ticks;t++){const i=Math.round(t/(Math.max(1,ticks-1))*(points.length-1)),date=points[i].date;html+=`<text class="axis-label" x="${x(i)}" y="${height-7}" text-anchor="${t===0?'start':t===ticks-1?'end':'middle'}">${new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',year:'2-digit',timeZone:'UTC'})}</text>`;}
  for (const s of [...series].reverse()) {
    let path='', gap=true;
    points.forEach((p,i)=>{const v=plotValue(p,mode,s);if(v===null){gap=true;return;}path+=`${gap?'M':'L'}${x(i).toFixed(2)},${y(v).toFixed(2)} `;gap=false;});
    if(mode==='drawdown') html+=`<path class="drawdown-fill" d="M${x(0)},${y(0)} ${path.replace(/^M/,'L')} L${x(points.length-1)},${y(0)} Z"/>`;
    html+=`<path class="${mode==='drawdown'?'drawdown-line':s==='net'?'net-line':s==='benchmark'?'spy-line':'gross-line'}" d="${path}"/>`;
  }
  if (selected !== null && points[selected]) {const p=points[selected];html+=`<line class="crosshair" x1="${x(selected)}" x2="${x(selected)}" y1="${top}" y2="${bottom}"/><circle class="selected-dot" cx="${x(selected)}" cy="${y(plotValue(p,mode))}" r="4"/>`;}
  svg.innerHTML = html;
}
function inspect(index) {
  if(!points.length)return;
  selected=Math.max(0,Math.min(points.length-1,index)); const p=points[selected];
  $('session').value=String(selected); $('session-date').textContent=p.date;
  const values = mode === 'drawdown' ? [['Drawdown',unsignedPct(p.drawdown)]] : [['Sports · net',pct(p.returnPct)],...($('spy-toggle').checked?[['SPY',pct(p.benchmark)]]:[]),...($('gross-toggle').checked?[['Sports · gross',pct(Number(p.gross)-100)]]:[])];
  values.push(['Open trades',String(p.openTrades)]);
  $('tooltip').innerHTML=`<strong>${escape(shortDate(p.date))}</strong>${values.map(([label,value])=>`<div class="tooltip-row"><span>${escape(label)}</span><span>${escape(value)}</span></div>`).join('')}`;
  $('tooltip').hidden=false; draw();
  const box=$('tooltip'); box.style.left=`${Math.max(48,Math.min(geometry.x(selected)+14,geometry.width-box.offsetWidth-10))}px`;
}
document.querySelectorAll('[data-range]').forEach(el=>el.addEventListener('click',()=>{range=el.dataset.range;update();}));
document.querySelectorAll('[data-mode]').forEach(el=>el.addEventListener('click',()=>{mode=el.dataset.mode;update();}));
['spy-toggle','gross-toggle','start-date','end-date'].forEach(id=>$(id).addEventListener('change',update));
$('chart').addEventListener('pointermove',event=>{if(!geometry || !points.length)return;const xx=event.clientX-$('chart').getBoundingClientRect().left;inspect(Math.round((xx-geometry.left)/(geometry.right-geometry.left)*(points.length-1)));});
$('chart').addEventListener('pointerleave',()=>{$('tooltip').hidden=true;selected=null;draw();});
$('session').addEventListener('input',()=>inspect(Number($('session').value)));
$('download').addEventListener('click',()=>{if(!points.length)return;const url=URL.createObjectURL(new Blob([csvFor(points)],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download=`astr-sports-pnl-${points[0].date}-${points.at(-1).date}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
$('formula-button').addEventListener('click',()=>$('formula-dialog').showModal());
$('close-formula').addEventListener('click',()=>$('formula-dialog').close());
$('formula-dialog').addEventListener('click',e=>{if(e.target===$('formula-dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});
try {
  const response=await fetch('/data/sports-baseline.json');if(!response.ok)throw new Error('Saved baseline unavailable');data=await response.json();
  if(!data.points?.length||!data.metrics)throw new Error('Saved baseline is incomplete');
  const m=data.metrics,f=data.formula;
  $('net-total').textContent=pct(m.total_return_net_pct);$('max-dd').textContent=unsignedPct(m.max_drawdown_pct);$('profit-factor').textContent=Number(m.profit_factor).toFixed(3);$('spy-total').textContent=pct(m.spy_buy_and_hold_pct);
  rows('trade-stats', [['Verified closed trades',m.closed_trades],['Win rate',unsignedPct(m.win_rate_pct)],['Average win',pct(m.average_win_pct),'positive'],['Average loss',pct(m.average_loss_pct),'negative'],['Average actual hold',`${Number(m.average_actual_sessions).toFixed(1)} sessions`]]);
  rows('context-stats',[['Starting universe',`${data.universe} stocks`],['Curve inception',shortDate(data.points[0].date)],['Data through',shortDate(data.asOf)],['Unresolved trades excluded',m.unresolved_trades],['Slippage / commissions','0.05% per side / $0']]);
  rows('formula-stats',[['Methodology',data.methodology],['Setups','Volatility breakout / trend pullback'],['Candidate horizons',`${f.horizon_grid.join(', ')} sessions`],['Expected net return gate',`> ${unsignedPct(Number(f.expected_net_floor)*100)}`],['Profit factor gate','> 1.0'],['Minimum curved grade',f.minimum_curved_grade],['Initial / trailing stop',`${Number(f.initial_stop_atr)} / ${Number(f.trail_stop_atr)} × ATR14`]]);
  $('provenance').textContent=`${data.points.length.toLocaleString()} saved daily P&L records · ${data.methodology}`;
  $('start-date').value=data.points[0].date;$('end-date').value=data.asOf;
  ['start-date','end-date'].forEach(id=>{$(id).min=data.points[0].date;$(id).max=data.asOf;});
  $('loading').hidden=true;$('content').hidden=false;update();new ResizeObserver(()=>{draw();}).observe($('chart'));
} catch(error) { $('loading').textContent='The saved baseline could not be loaded. Please reload to try again.';$('loading').setAttribute('role','alert');$('download').disabled=true;$('formula-button').disabled=true; }
