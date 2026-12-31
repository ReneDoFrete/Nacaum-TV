(() => {
 const panel=document.querySelector('.player-panel');
 if(!panel || typeof state==='undefined')return;
 const wrap=document.createElement('div');wrap.id='mobileQuickWrap';
 const strip=document.createElement('div');strip.id='mobileQuickChannels';strip.setAttribute('aria-label','Troca rápida de canais');
 function arrow(label, glyph){const b=document.createElement('button');b.type='button';b.className='quick-arrow';b.setAttribute('aria-label',label);b.textContent=glyph;return b;}
 const prev=arrow('Canais anteriores','‹'),next=arrow('Mais canais','›');wrap.append(prev,strip,next);panel.append(wrap);
 const mobile=matchMedia('(max-width:800px) and (orientation:portrait)');
 const batch=20;let list=[],cursor=0,signature='',generation=0,loading=false,buttons=new Map();
 function update(){prev.disabled=strip.scrollLeft<=1;next.disabled=cursor>=list.length&&strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-2;}
 function append(){const end=Math.min(cursor+batch,list.length),frag=document.createDocumentFragment();for(;cursor<end;cursor++){
 const c=list[cursor],b=document.createElement('button');b.type='button';b.setAttribute('aria-label',c.name);b.setAttribute('aria-pressed',String(c.id===state.selected));b.classList.toggle('selected',c.id===state.selected);
 if(c.logo){const img=document.createElement('img');img.src=c.logo;img.alt='';img.loading='lazy';img.decoding='async';img.onerror=()=>img.remove();b.append(img);}
 const label=document.createElement('span');label.textContent=c.name;b.append(label);b.onclick=()=>{if(state.selected!==c.id){history.replaceState(null,'','#'+c.id);selectChannel(c.id);refresh();}};buttons.set(c.id,b);frag.append(b);
 }strip.append(frag);update();}
 function more(advance=false){if(loading||cursor>=list.length)return;loading=true;const g=generation;requestAnimationFrame(()=>{if(g!==generation)return;loading=false;append();if(advance)strip.scrollBy({left:Math.max(70,strip.clientWidth-65),behavior:'smooth'});});}
 function refresh(){if(!mobile.matches)return;const filtered=state.channels.filter(matchesChannel);const key=JSON.stringify([state.category,document.getElementById('channelSearch')?.value,filtered.map(c=>c.id)]);if(key!==signature){signature=key;generation++;loading=false;list=filtered;cursor=0;buttons.clear();strip.replaceChildren();strip.scrollLeft=0;append();}for(const [id,b] of buttons){const active=id===state.selected;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));}update();}
 prev.onclick=()=>strip.scrollBy({left:-Math.max(70,strip.clientWidth-65),behavior:'smooth'});
 next.onclick=()=>{if(strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-3&&cursor<list.length){more(true);return;}strip.scrollBy({left:Math.max(70,strip.clientWidth-65),behavior:'smooth'});};
 strip.addEventListener('scroll',()=>{update();if(strip.scrollWidth-strip.scrollLeft-strip.clientWidth<strip.clientWidth*1.5)more();},{passive:true});
 let pending=false;function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;refresh();});}
 const observer=new MutationObserver(schedule);for(const id of ['playingName','categoryFilters','visibleCount']){const el=document.getElementById(id);if(el)observer.observe(el,{childList:true,subtree:true,characterData:true});}
 document.getElementById('channelSearch')?.addEventListener('input',schedule);document.getElementById('channelList')?.addEventListener('click',schedule);mobile.addEventListener('change',schedule);window.addEventListener('resize',update);schedule();
})();
