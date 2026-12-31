const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const stamp=s=>new Date(s).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'});
export function mountSelfCheck(panel){
  const result=panel.querySelector('#sc-result'), recent=panel.querySelector('#sc-recent'), run=panel.querySelector('#sc-run');
  let busy=false, latest=0;
  const draw=(row,preview=false)=>{
    result.replaceChildren();
    if(!row){result.append(node('p','No checks recorded yet.','sc-muted'));return;}
    const title=node('p');
    title.append(node('span',row.ok?'Healthy':'Problems found',row.ok?'sc-good':'sc-bad'),node('span',' '+stamp(row.checked_at)+' · '+row.note,'sc-muted'));
    result.append(title);
    if(preview)result.append(node('p','Manual check: read-only; no repair or history write.','sc-muted'));
    for(const i of row.issues??[])result.append(node('p','• '+i,'sc-bad'));
    for(const r of row.repairs??[])result.append(node('p','• fixed: '+r,'sc-good'));
  };
  async function refresh(preview=false){
    if(busy)return;busy=true;const turn=++latest;run.disabled=true;if(preview)run.textContent='Checking…';
    try{
      const res=await fetch('/api/market-data/self-check-history'+(preview?'?preview=1':''),{cache:'no-store'});
      if(!res.ok)throw Error('unavailable');
      const {checks,preview:check}=await res.json();if(turn!==latest)return;
      draw(check??checks[0],!!check);recent.replaceChildren();
      for(const row of checks){const li=node('li'),count=(row.issues??[]).length;
        li.append(node('span',stamp(row.checked_at),'sc-muted'),node('span',row.ok?((row.repairs??[]).length?'fixed '+row.repairs.length:'nothing wrong'):count+' problem'+(count===1?'':'s'),row.ok?'sc-good':'sc-bad'));recent.append(li);}
    }catch{result.replaceChildren(node('p','Self-check history unavailable. No health conclusion is available.','sc-bad'));recent.replaceChildren();}
    finally{busy=false;run.disabled=false;run.textContent='Run check now';}
  }
  run.addEventListener('click',()=>refresh(true));
  setInterval(()=>{if(!panel.hidden&&!document.hidden)void refresh();},60000);
  return ()=>refresh();
}
