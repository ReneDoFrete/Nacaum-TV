(() => {
 const panel=document.querySelector('.player-panel');
 if(!panel || typeof state==='undefined')return;
 const strip=document.createElement('div');strip.id='mobileQuickChannels';strip.setAttribute('aria-label','Troca rápida de canais');panel.append(strip);
 const mobile=matchMedia('(max-width:800px) and (orientation:portrait)');
 let signature='';
 function refresh(){
  if(!mobile.matches)return;
  const list=state.channels.filter(matchesChannel);
  const index=list.findIndex(c=>c.id===state.selected);
  const start=Math.max(0,index-2);
  const items=list.slice(start,start+12);
  const key=JSON.stringify([state.selected,items.map(c=>[c.id,c.name,c.logo])]);
  if(key===signature)return;signature=key;
  strip.replaceChildren();
  for(const c of items){
   const b=document.createElement('button');b.type='button';b.classList.toggle('selected',c.id===state.selected);b.setAttribute('aria-label',c.name);b.setAttribute('aria-pressed',String(c.id===state.selected));
   if(c.logo){const img=document.createElement('img');img.src=c.logo;img.alt='';img.loading='lazy';img.onerror=()=>img.remove();b.append(img);}
   const label=document.createElement('span');label.textContent=c.name;b.append(label);
   b.onclick=()=>{history.replaceState(null,'','#'+c.id);selectChannel(c.id);refresh();};strip.append(b);
  }
 }
 let pending=false;function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;refresh();});}
 const observer=new MutationObserver(schedule);
 for(const id of ['playingName','categoryFilters','visibleCount']){const el=document.getElementById(id);if(el)observer.observe(el,{childList:true,subtree:true,characterData:true});}
 document.getElementById('channelSearch')?.addEventListener('input',schedule);mobile.addEventListener('change',schedule);schedule();
})();
