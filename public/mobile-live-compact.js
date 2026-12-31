(() => {
 const panel=document.querySelector('.player-panel');
 if(!panel || typeof state==='undefined')return;
 const wrap=document.createElement('div');wrap.id='mobileQuickWrap';
 const strip=document.createElement('div');strip.id='mobileQuickChannels';strip.setAttribute('aria-label','Troca rápida de canais');
 function arrow(label, glyph){const b=document.createElement('button');b.type='button';b.className='quick-arrow';b.setAttribute('aria-label',label);b.textContent=glyph;return b;}
 const prev=arrow('Canais anteriores','‹'),next=arrow('Mais canais','›');wrap.append(prev,strip,next);prev.classList.add("quick-prev");next.classList.add("quick-next");panel.append(wrap);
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
 // Paginação sob demanda da lista vertical, somente no mobile.
 const host=document.getElementById('channelList');
 const originalRender=renderChannels;
 let verticalList=[], verticalCursor=0, verticalKey='', verticalBusy=false, verticalGeneration=0, numbers=new Map();
 function appendVertical(){
   const end=Math.min(verticalCursor+40,verticalList.length);let html='';
   for(;verticalCursor<end;verticalCursor++){
     const c=verticalList[verticalCursor],cat=c.category||'Outros';
     if(state.category==='Todos' && (verticalCursor===0 || (verticalList[verticalCursor-1].category||'Outros')!==cat)) html+=`<div class="mobile-category-heading">${escapeHtml(cat)}</div>`;
     html+=channelMarkup(c).replace('<div class="channel-logo">',`<span class="mobile-channel-number">${numbers.get(c.id)}</span><div class="channel-logo">`);
   }
   host.insertAdjacentHTML('beforeend',html);
 }
 function moreVertical(){if(!mobile.matches||verticalBusy||verticalCursor>=verticalList.length)return;verticalBusy=true;const g=verticalGeneration;requestAnimationFrame(()=>{if(g!==verticalGeneration)return;verticalBusy=false;appendVertical();});}
 renderChannels=async function(){
   if(!mobile.matches){verticalKey='';verticalGeneration++;verticalBusy=false;return originalRender();}
   ++renderGeneration;
   const filtered=state.channels.filter(matchesChannel);
   const groups=new Map();for(const c of state.channels){const cat=c.category||'Outros';if(!groups.has(cat))groups.set(cat,[]);groups.get(cat).push(c);}
   const ordered=[...groups.keys()].filter(c=>c!=='+18');if(groups.has('+18'))ordered.push('+18');
   const all=ordered.flatMap(c=>groups.get(c));numbers=new Map(all.map((c,i)=>[c.id,i+1]));
   const allowed=new Set(filtered.map(c=>c.id));const sorted=all.filter(c=>allowed.has(c.id));
   const key=JSON.stringify([state.category,document.getElementById('channelSearch').value,sorted.map(c=>c.id)]);
   const same=key===verticalKey,top=same?host.scrollTop:0,limit=same?Math.max(40,verticalCursor):40;
   verticalKey=key;verticalGeneration++;verticalBusy=false;verticalList=sorted;verticalCursor=0;
   document.getElementById('visibleCount').textContent=sorted.length;
   host.innerHTML=sorted.length?'':'<div class="empty">Nenhum canal encontrado.</div>';
   while(verticalCursor<Math.min(limit,sorted.length))appendVertical();host.scrollTop=top;
 };
 host.addEventListener('scroll',()=>{if(host.scrollHeight-host.scrollTop-host.clientHeight<Math.max(180,host.clientHeight))moreVertical();},{passive:true});
 mobile.addEventListener('change',()=>renderChannels());
 if(mobile.matches&&state.channels.length)renderChannels();
 let pending=false;function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;refresh();});}
 const observer=new MutationObserver(schedule);for(const id of ['playingName','categoryFilters','visibleCount']){const el=document.getElementById(id);if(el)observer.observe(el,{childList:true,subtree:true,characterData:true});}
 document.getElementById('channelSearch')?.addEventListener('input',schedule);document.getElementById('channelList')?.addEventListener('click',schedule);mobile.addEventListener('change',schedule);window.addEventListener('resize',update);schedule();
})();
