let vodConfirmedAt=0;
let vodGeneration=null,vodGenerationBusy=false,vodKeepPaused=false;
let vodUnavailable=true,vodInterrupted=false,vodOutageLastLabel='';
let vodRecoveryBusy=false;
const isVodUrl=url=>String(url||'').startsWith('/api/vod-stream?');
const stripVodSources=s=>Object.fromEntries(['dub','leg'].map(k=>[k,(s?.[k]||[]).filter(url=>!isVodUrl(url))]));

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pic=(p,size='w342')=>p?`https://image.tmdb.org/t/p/${size}${p}`:'';
const st={category:'home',letter:'A',items:[],shown:0,query:'',sort:'original',selected:null,detail:null,episodes:[],hls:null,sources:[],token:0,loading:false};
let metadataIndex=null;const cache=new Map(),favorites=new Set(JSON.parse(localStorage.getItem('nacaum-vod-favorites')||'[]'));
const cats={home:'On Demand',movie:'Filmes',series:'Séries',anime:'Animes',dorama:'Doramas',kids:'Kids',novela:'Novelas'};
const normFav=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s*\((?:19|20)\d{2}\)\s*$/,'').replace(/[^a-z0-9]+/g,' ').trim();
const favKey=i=>`${i.type==='movie'?'movie':'tv'}:${i.tmdbId||normFav(i.title)}`;
function updateFavoriteStore(i,detail){const key=favKey(i),storeKey='nacaum-vod-favorite-details';let store={};try{store=JSON.parse(localStorage.getItem(storeKey)||'{}')}catch{}if(favorites.has(key)){store[key]={title:i.title,type:i.category||i.type,tmdbId:i.tmdbId||detail?.id||null,poster_path:detail?.poster_path||i.poster_path||'',year:i.year||String(detail?.first_air_date||detail?.release_date||'').slice(0,4),letter:sourceLetter(i.title)}}else delete store[key];localStorage.setItem('nacaum-vod-favorites',JSON.stringify([...favorites]));localStorage.setItem(storeKey,JSON.stringify(store));}
async function api(q){const r=await fetch('/api/ondemand?'+new URLSearchParams(q));if(!(r.headers.get('content-type')||'').includes('json'))throw Error(`API retornou HTTP ${r.status} em vez de JSON`);const data=await r.json();if(!r.ok)throw Error(data.error||'Erro na API');return data}
function keyOf(i){return `${i.type}:${i.tmdbId||i.title}`}
function getDetail(i){return cache.get(keyOf(i))||{}}
function card(i){const d=getDetail(i),title=d.title||d.name||i.title,year=(d.release_date||d.first_air_date||i.year||i.title.match(/\((\d{4})\)/)?.[1]||'').slice(0,4);return `<button class="movie-card" ${!d.poster_path?`data-poster-title="${esc(i.title)}" data-poster-id="${esc(i.tmdbId||'')}" data-poster-kind="${i.type==='movie'?'movie':'tv'}" data-poster-year="${esc(year)}"`:''} data-key="${esc(i.key)}" data-movie-title="${esc(i.title)}" data-movie-type="${esc(i.type==='movie'?'movie':'tv')}" data-tmdb-id="${esc(i.tmdbId||d.id||'')}" title="${esc((d.genres||[]).map(g=>g.name||g).join(' · '))}"><div class="poster">${d.poster_path?`<img loading="lazy" src="${pic(d.poster_path)}" alt="">`:`<span class="no-poster">${esc(title)}</span>`}<span class="movie-badge">${i.type==='movie'?(i.hasDub?'DUB':i.hasLeg?'LEG':'FILME'):i.category==='anime'?'ANIME':i.category==='dorama'?'DORAMA':i.category==='kids'?'KIDS':i.category==='novela'?'NOVELA':'SÉRIE'}</span></div><strong>${esc(title)}</strong><small>${esc(year)}</small></button>`}
function filtered(){let items=st.items.filter(i=>i.title.toLocaleLowerCase('pt-BR').includes(st.query));if(location.hash==='#favoritos')items=items.filter(i=>favorites.has(favKey(i)));if(st.sort==='year')items.sort((a,b)=>String(getDetail(b).release_date||getDetail(b).first_air_date||b.year||'').localeCompare(String(getDetail(a).release_date||getDetail(a).first_air_date||a.year||'')));else if(st.sort==='rating')items.sort((a,b)=>(getDetail(b).vote_average||0)-(getDetail(a).vote_average||0));else if(st.sort==='name')items.sort((a,b)=>a.title.localeCompare(b.title,'pt-BR'));return items}
function render(reset=false){if(reset){st.shown=0;$('#moviesGrid').innerHTML=''}const list=filtered(),chunk=list.slice(st.shown,st.shown+36);$('#moviesGrid').insertAdjacentHTML('beforeend',chunk.map(card).join(''));st.shown+=chunk.length;$('#moreMovies').hidden=st.shown>=list.length;$('#statusText').textContent=`${list.length.toLocaleString('pt-BR')} títulos • ${st.category==='anime'||st.category==='dorama'?'Catálogo':`Letra ${st.letter}`}`;enrich(chunk)}
async function enrich(chunk){const token=st.token;const itemsByKey=new Map(st.items.map(x=>[x.key,x]));const candidates=[...new Map(chunk.filter(x=>!cache.has(keyOf(x))).map(x=>[keyOf(x),x])).values()].slice(0,24);let index=0;async function worker(){while(index<candidates.length){const i=candidates[index++];try{const d=i.tmdbId?await api({id:i.tmdbId,type:i.type==='movie'?'movie':'tv'}):(await api({search:i.title.replace(/\s*\(\d{4}\)\s*$/,''),type:i.type==='movie'?'movie':'tv'})).results?.[0]||{};cache.set(keyOf(i),d);if(token===st.token)document.querySelectorAll('.movie-card').forEach(el=>{const item=itemsByKey.get(el.dataset.key);if(item&&keyOf(item)===keyOf(i))el.outerHTML=card(item)})}catch{cache.set(keyOf(i),{})}}}await Promise.all(Array.from({length:3},worker))}
function updateTabs(){document.querySelectorAll('.movie-tabs [data-category]').forEach(b=>b.classList.toggle('active',b.dataset.category===st.category));$('#homeSections').hidden=!['home','movie','series','anime','dorama','kids','novela'].includes(st.category);$('#catalogSection').hidden=['home','movie','series','anime','dorama','kids','novela'].includes(st.category);document.body.classList.toggle('vod-movie-view',['movie','series','anime','dorama','kids','novela'].includes(st.category));$('#pageTitle').textContent=cats[st.category];$('#pageSubtitle').textContent=st.category==='home'?'Filmes, séries, animes e doramas. Lançamentos, clássicos e produções completas.':'Catálogo completo com busca, informações e favoritos.';$('#letters').hidden=['home'].includes(st.category)}
async function loadCategory(cat,letter='A'){st.category=cat;window.nacaumCurrentVodCategory=cat;window.nacaumRenderContinue?.();st.letter=letter;st.token++;st.query='';$('#movieSearch').value='';updateTabs();if(cat==='home'){window.nacaumRenderDiscover?.('home');return}if(['movie','series','anime','dorama','kids','novela'].includes(cat)&&letter==='A'&&!new URLSearchParams(location.search).has('title')&&!new URLSearchParams(location.search).has('catalog')){window.nacaumRenderDiscover?.(cat);return}$('#moviesGrid').innerHTML='<p>Carregando catálogo…</p>';$('#statusText').textContent='Buscando títulos…';document.querySelectorAll('.letters button').forEach(b=>b.classList.toggle('active',b.dataset.letter===letter));try{let data;try{if(cat==='series'){metadataIndex ||=await window.nacaumCatalog();data={items:metadataIndex.filter(x=>(x.type==='series'||x.type==='tv')&&(!x.category||x.category==='series')&&x.letter===letter).map((x,n)=>({...x,key:'series-'+letter+'-'+n,sources:{dub:[],leg:[]}}))}}else data=await api({category:cat,letter})}catch(e){if(cat!=='anime'&&cat!=='dorama')throw e;data={items:[]}};
let sourceItems=data.items||[];if(cat==='anime'||cat==='dorama')sourceItems=sourceItems.filter(x=>sourceLetter(x.title)===letter);
if(false){
 const rows=await fetch('/highlights.json').then(r=>r.json()).catch(()=>[]);
 const row=rows.find(r=>normTitle(r.name)===normTitle(cat==='anime'?'Animes':'Doramas'));
 const featured=(row?.items||[]).map((x,n)=>({...x,type:'tv',key:`${cat}-featured-${n}`,sources:{dub:[],leg:[]},hasDub:false,hasLeg:false}));
 sourceItems=[...featured,...sourceItems];
}
metadataIndex ||= await window.nacaumCatalog();const lookupByAlias=new Map();for(const m of metadataIndex)for(const alias of VodIdentity.names(m)){const k=VodIdentity.kind(m)+':'+normTitle(alias);if(!lookupByAlias.has(k))lookupByAlias.set(k,m);else if(lookupByAlias.get(k)!==m)lookupByAlias.set(k,null);}st.items=VodIdentity.dedupe(sourceItems.map(x=>{const m=lookupByAlias.get(VodIdentity.kind(x)+':'+normTitle(x.title));return m&&(!x.tmdbId||!m.tmdbId||String(x.tmdbId)===String(m.tmdbId))?VodIdentity.merge({...m,...x,tmdbId:x.tmdbId||m.tmdbId,poster_path:x.poster_path||m.poster_path},m):x}));for(const item of st.items){if(item.poster_path)cache.set(keyOf(item),{...getDetail(item),poster_path:item.poster_path,genres:(item.genres||[]).map(g=>typeof g==='string'?{name:g}:g),title:item.title})}if(metadataIndex){const lookup=new Map(metadataIndex.filter(x=>['anime','dorama','kids','novela'].includes(cat)?true:x.type===cat).map(x=>[normTitle(x.title),x]));for(const item of st.items){const m=lookup.get(normTitle(item.title));if(m){item.tmdbId ||=m.tmdbId;cache.set(keyOf(item),{...getDetail(item),poster_path:m.poster_path,genres:m.genres.map(name=>({name}))})}}}render(true)}catch(e){$('#moviesGrid').innerHTML=`<p>Não foi possível carregar: ${esc(e.message)}</p>`;$('#statusText').textContent='Falha ao carregar'}}
async function loadHome(){const grid=$('#homeGrid'),trending=$('#trendingGrid');grid.innerHTML='<p>Carregando filmes…</p>';trending.innerHTML='';try{const data=await api({category:'movie',letter:'A'});const items=(data.items||[]).filter(i=>i.tmdbId).slice(0,30);st.items=items;grid.innerHTML=items.slice(0,12).map(card).join('');trending.innerHTML=items.slice(12,24).map(card).join('');enrich(items.slice(0,24))}catch(e){grid.textContent=e.message}}
async function detailFor(i){let d=getDetail(i);if(!d.overview||!d.poster_path){try{if(i.tmdbId)d=await api({id:i.tmdbId,type:i.type==='movie'?'movie':'tv'});else{const results=await api({search:i.title.replace(/\s*\(\d{4}\)\s*$/,''),type:i.type==='movie'?'movie':'tv'});d=results.results?.[0]||{}}}catch{d={}}cache.set(keyOf(i),d)}return d}
// Consulta a lista de fontes por inicial, sem baixar todo o catálogo.
const sourceLookupCache=new Map();
function sourceLetter(title){const initial=String(title||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').charAt(0).toUpperCase();return /^[A-Z]$/.test(initial)?initial:'#'}
async function originalMovieSources(item){
 if(item.type!=='movie')return item.sources||{dub:[],leg:[]};
 const aliases=VodIdentity.names(item), wanted=new Set(aliases.map(normTitle));const letters=[...new Set(aliases.map(sourceLetter))];const lists=await Promise.all(letters.map(letter=>{if(!sourceLookupCache.has(letter))sourceLookupCache.set(letter,fetch('/api/movie-sources?letter='+encodeURIComponent(letter)+'&rev=player2').then(async r=>{if(!r.ok)throw Error('Fontes indisponíveis');return r.json()}).catch(e=>{sourceLookupCache.delete(letter);throw e}));return sourceLookupCache.get(letter).catch(()=>[])}));return VodIdentity.sources(item.sources,...lists.flat().filter(x=>item.tmdbId&&x.tmdbId?String(x.tmdbId)===String(item.tmdbId):VodIdentity.names(x).some(n=>wanted.has(normTitle(n)))).map(x=>x.sources||x));
}
async function movieSources(item){const [old,extra]=await Promise.all([originalMovieSources(item).catch(()=>({dub:[],leg:[]})),item.type==='movie'?fetch('/api/vod-extra?'+new URLSearchParams({kind:'movie',title:item.title,id:item.tmdbId||''})).then(r=>r.json()).catch(()=>({})):Promise.resolve({})]);return Object.fromEntries(['dub','leg'].map(k=>[k,[...new Set([...(old[k]||[]),...(extra.sources?.[k]||[])])]]))}
function paintItem(i,d,pending,detailsPending){st.detail=d;const title=d.title||d.name||i.title,year=String(d.release_date||d.first_air_date||i.year||'').slice(0,4);const bg=pic(d.backdrop_path,'w1280');const genres=(d.genres||[]).map(g=>g.name||g).join(' · ');const cast=(d.credits?.cast||[]).slice(0,8).map(c=>c.name).join(', ');const runtime=d.runtime?`${d.runtime} min`:d.number_of_seasons?`${d.number_of_seasons} temporada(s)`:'';i.tmdbId ||= d.id;const fav=favorites.has(favKey(i));const directors=(d.credits?.crew||[]).filter(c=>c.job==='Director').map(c=>c.name).slice(0,3).join(', ');const writers=(d.credits?.crew||[]).filter(c=>['Writer','Screenplay'].includes(c.job)).map(c=>c.name).slice(0,3).join(', ');const classification=i.classification||d.release_dates?.results?.find(x=>x.iso_3166_1==='BR')?.release_dates?.find(x=>x.certification)?.certification||'—';
 $('#movieDetails').innerHTML=`<div class="details-hero" ${bg?`style="background-image:url('${bg}')"`:''}><div class="details-layout">${d.poster_path?`<img src="${pic(d.poster_path,'w500')}" alt="">`:'<div class="poster">Sem pôster</div>'}<div><p class="eyebrow">${i.type==='movie'?'FILME':i.category==='anime'?'ANIME':i.category==='dorama'?'DORAMA':i.category==='kids'?'KIDS':i.category==='novela'?'NOVELA':'SÉRIE'} · NAÇAUM TV</p><h2>${esc(title)}</h2><p class="details-meta">⭐ ${d.vote_average?Number(d.vote_average).toFixed(1):'—'} · ${esc(year)} · ${esc(runtime)}</p><p>${esc(genres)}</p><div class="watch-buttons">${i.type==='movie'?(pending?'<button disabled>Consultando servidores…</button>':`${i.sources?.dub?.length?'<button data-play="dub">▶ Assistir dublado</button>':''}${i.sources?.leg?.length?'<button data-play="leg">▶ Assistir legendado</button>':''}${!i.sources?.dub?.length&&!i.sources?.leg?.length?'<span class="source-unavailable">Nenhuma fonte encontrada para este título.</span>':''}`):'<button id="watchFirst" disabled>Carregando episódios…</button>'}<button id="favoriteItem">${fav?'♥ Favoritado':'♡ Favoritar'}</button></div><p>${esc(d.overview||(detailsPending?'Carregando informações…':'Sinopse indisponível no TMDB.'))}</p><p class="detail-credits"><b>Direção:</b> ${esc(directors||'Não informada')}</p><p class="detail-credits"><b>Roteiro:</b> ${esc(writers||'Não informado')}</p><p class="detail-credits"><b>Elenco:</b> ${esc(cast||'Não informado')}</p><p class="detail-credits"><b>Classificação:</b> ${esc(classification)}</p><p class="detail-credits"><b>Popularidade TMDB:</b> ${Number(d.popularity||0).toFixed(0)}</p></div></div></div><div id="episodesPanel"></div>`;
}
async function openItem(entry){
 const i={...entry};st.selected=i;st.episodes=[];$('#movieModal').hidden=false;document.body.style.overflow='hidden';
 let d={...i,...getDetail(i)},pending=true,detailsPending=true;
 const active=()=>st.selected===i;
 const paint=()=>{if(active())paintItem(i,d,pending,detailsPending)};
 paint();
 const identityJob=fetch('/api/vod-identities?'+new URLSearchParams({kind:i.type==='movie'?'movie':'tv',title:i.title,id:i.tmdbId||''})).then(r=>r.json()).catch(()=>null);
 const indexJob=metadataIndex?Promise.resolve(metadataIndex):window.nacaumCatalog().catch(()=>[]);
 const [identity,index]=await Promise.all([identityJob,indexJob]);if(!active())return;
 metadataIndex ||=index;if(identity?.title)Object.assign(i,VodIdentity.merge(i,identity));const match=metadataIndex.find(x=>VodIdentity.same(x,i));if(match)Object.assign(i,VodIdentity.merge(i,match));
 d={...i,...getDetail(i),...d};paint();
 const details=detailFor(i).then(result=>{if(!active())return;d={...d,...result};detailsPending=false;paint()});
 const sources=i.type==='movie'?movieSources(i).catch(()=>({dub:[],leg:[]})).then(result=>{if(!active())return;i.sources=VodIdentity.sources(i.sources,result);i.hasDub=!!i.sources.dub.length;i.hasLeg=!!i.sources.leg.length;pending=false;paint()}):Promise.resolve();
 await Promise.all([details,sources]);if(active()&&i.type!=='movie')await loadEpisodes(i,d);
}
async function loadEpisodes(i,d){const panel=$('#episodesPanel');panel.innerHTML='<section class="episode-section"><h3>Carregando episódios…</h3></section>';let episodes=[];const jobs=[api({category:i.category||'series',episodes:i.title,year:String(d.first_air_date||i.year||'').slice(0,4),tmdbId:i.tmdbId||''}).catch(()=>({}))];const map=new Map();for(const result of await Promise.all(jobs))for(const e of result.episodes||[]){const k=e.season+':'+e.episode;map.set(k,{...e,sources:VodIdentity.sources(map.get(k)?.sources,e.sources)});}episodes=[...map.values()].sort((a,b)=>a.season-b.season||a.episode-b.episode);if(st.selected!==i)return;st.episodes=episodes;const firstBtn=$('#watchFirst');if(firstBtn){firstBtn.disabled=!episodes.length;firstBtn.textContent=episodes.length?'▶ Assistir primeiro episódio':'Episódios indisponíveis'}const seasons=[...new Set(episodes.map(x=>x.season))].sort((a,b)=>a-b);if(!episodes.length){panel.innerHTML='<section class="episode-section"><h3>Episódios</h3><p>Não foram encontrados episódios vinculados a este título nas listas consultadas.</p></section>';return}panel.innerHTML=`<section class="episode-section"><div class="episode-controls"><h3>Episódios (${episodes.length})</h3><select id="seasonSelect">${seasons.map(s=>`<option value="${s}">Temporada ${s}</option>`).join('')}</select><select id="langSelect"><option value="dub">Dublado</option><option value="leg">Legendado</option></select></div><div id="episodeList" class="episode-list"></div></section>`;$('#seasonSelect').onchange=()=>renderEpisodes();$('#langSelect').onchange=()=>renderEpisodes();renderEpisodes();}
async function renderEpisodes(){const season=Number($('#seasonSelect').value),eps=st.episodes.filter(x=>x.season===season),container=$('#episodeList');container.innerHTML=eps.map(ep=>`<button class="episode-item" data-season="${ep.season}" data-episode="${ep.episode}"><div class="poster" style="aspect-ratio:16/9">▶</div><strong>Episódio ${ep.episode}</strong><small>${ep.sources.dub.length?'DUB ':''}${ep.sources.leg.length?'LEG':''}</small></button>`).join('');if(st.selected?.tmdbId){try{const data=await api({tvId:st.selected.tmdbId,season});if(Number($('#seasonSelect')?.value)!==season)return;for(const ep of data.episodes||[]){const el=container.querySelector(`[data-episode="${ep.episode_number}"]`);if(el){el.querySelector('.poster').outerHTML=ep.still_path?`<img loading="lazy" src="${pic(ep.still_path,'w500')}" alt="">`:'<div class="poster" style="aspect-ratio:16/9">▶</div>';el.querySelector('strong').textContent=`${ep.episode_number}. ${ep.name||'Episódio'}`}}}catch{}}}
function closeModal(){st.selected=null;$('#movieModal').hidden=true;document.body.style.overflow=''}
function formatTime(s){if(!Number.isFinite(s))return '--:--';const n=Math.max(0,Math.floor(s));const h=Math.floor(n/3600),m=Math.floor(n/60)%60;const tail=`${String(m).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;return h?`${h}:${tail}`:tail}
let sourceTimer=null,sourceAttempt=0,sourceIndex=0,sourceStarted=false,sourceChanging=false;
let doomsdayRetryTimer=null,doomsdayLastAttemptAt=0,doomsdayHasPlayed=false;
const DOOMSDAY_R2_URL='https://nacaum-r2-stream.reneenzo333.workers.dev/filme.mp4';
const DOOMSDAY_SECONDARY_URL='https://specified-farming-incorporated-limits.trycloudflare.com/filmes/filmedub.mp4';
const DOOMSDAY_FILME_URL='https://specified-farming-incorporated-limits.trycloudflare.com/filmes/filme.mp4';
const DOOMSDAY_DUBBED_HLS_URL='https://edge1-madrid-sprintcdn.r66nv9ed.com/hls2/05/12719/fs7wtwrrkzdy_x/master.m3u8?t=fjvA0r9F2CJf9W1FF7F9e2YKCuo9FoqCMFgNtQF_X6Y&s=1797467276&e=10800&f=63595052&srv=1075&asn=&sp=5500&p=0';
const isDoomsday=()=>Number(st.selected?.tmdbId)===1003596||/vingadores\s*:\s*doomsday|avengers\s*:\s*doomsday/i.test(String(st.selected?.title||''));
function showDoomsdayReconnect(){
 let el=$('#doomsdayReconnect');
 if(!el){el=document.createElement('div');el.id='doomsdayReconnect';el.className='doomsday-reconnect';el.setAttribute('role','status');el.setAttribute('aria-live','polite');el.innerHTML='<span class="doomsday-spinner" aria-hidden="true"></span><strong>Reconectando...</strong><small>Estamos tentando restabelecer a transmissão.</small>';$('#cinema').append(el)}
 el.hidden=false;
}
function hideDoomsdayReconnect(){const el=$('#doomsdayReconnect');if(el)el.hidden=true;if(doomsdayRetryTimer){clearTimeout(doomsdayRetryTimer);doomsdayRetryTimer=null}}
function scheduleDoomsdayRetry(){
 if(!isDoomsday()||$('#cinema').hidden||doomsdayRetryTimer)return;
 showDoomsdayReconnect();
 const wait=Math.max(0,1000-(Date.now()-doomsdayLastAttemptAt));
 doomsdayRetryTimer=setTimeout(()=>{
  doomsdayRetryTimer=null;
  if($('#cinema').hidden||!isDoomsday())return;
  if(!st.sources.length){scheduleDoomsdayRetry();return}
  const index=Array.from({length:st.sources.length},(_,i)=>(sourceIndex+1+i)%st.sources.length).find(i=>!blocked(i,0));
  if(index===undefined){playerMessage("Nenhuma fonte com vídeo disponível.");return;}
  playSource(index,true,0);
 },wait);
}
let proxyStage=0, healthTimer=null, frameRequest=null, resumePosition=null;
function loadingClock(){ $('#timeLabel').textContent="∞ / ∞"; $('#seek').disabled=true; $('#seek').value=0; }
function syncClock(){const v=$('#movieVideo');if(!sourceStarted||sourceChanging||v.readyState<2){loadingClock();return} $('#seek').disabled=false; $('#timeLabel').textContent=`${formatTime(v.currentTime)} / ${formatTime(v.duration)}`;if(Number.isFinite(v.duration)&&v.duration>0)$('#seek').value=100*v.currentTime/v.duration;}
let health=new Set(), healthIds=[], healthSession=0;
async function healthHash(url){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url));return (url.startsWith('/api/vod-stream?')?'vod:':'saimo:')+Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}
async function healthCall(action,ids){try{const r=await fetch('/api/video-health',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,ids}),signal:AbortSignal.timeout(2500)});return r.ok?await r.json():{}}catch{return {}}}
function healthRecord(index,stage,reason){const id=healthIds[index];if(!id)return;if(['audio-only','video-curto'].includes(reason)){health.add(id);void healthCall('fail',[id])}else if(reason==='ok'&&health.has(id)){health.delete(id);void healthCall('ok',[id])}}
function blocked(index,stage){return health.has(healthIds[index])}
function invalidResolution(v){return v.readyState>=2&&Number.isFinite(v.duration)&&v.duration>0&&!v.videoWidth&&!v.videoHeight&&!v.seeking}
function clearHealth(){clearInterval(healthTimer);healthTimer=null;if(frameRequest!==null)$('#movieVideo').cancelVideoFrameCallback?.(frameRequest);frameRequest=null}
// Alguns provedores exibem um vídeo curto de manutenção em vez do filme.
function skipMaintenanceClip(){
 const video=$('#movieVideo');
 if($('#cinema').hidden||sourceChanging||!st.sources.length)return false;
 if(Number.isFinite(video.duration)&&video.duration>0&&video.duration<30){
  console.warn('[VOD] Fonte com duração inferior a 30s; testando próxima:',st.sources[sourceIndex]);
  nextSource('video-curto');
  return true;
 }
 return false;
}
function watchHealth(attempt){
 if(healthTimer!==null||sourceStarted||sourceChanging)return;
 const v=$('#movieVideo');let last=v.currentTime,elapsed=0,zeroSince=null;
 const confirm=()=>{if(attempt!==sourceAttempt||sourceChanging)return;sourceStarted=true;if(isDoomsday())doomsdayHasPlayed=true;clearSourceTimer();clearHealth();healthRecord(sourceIndex,proxyStage,'ok');if(isDoomsday())hideDoomsdayReconnect();playerMessage('');syncClock()};
 const check=()=>{
  if(attempt!==sourceAttempt||sourceChanging||$('#cinema').hidden)return;
  if(v.readyState>=2&&!v.seeking&&v.videoWidth>0&&v.videoHeight>0){if(!skipMaintenanceClip())confirm();return}
  const now=v.currentTime,delta=now-last;last=now;
  if(v.paused||v.seeking||document.hidden||v.readyState<3||!invalidResolution(v)){zeroSince=null;elapsed=0;return}
  if(delta<=0||delta>0.5){zeroSince=null;elapsed=0;return}
  if(zeroSince===null){zeroSince=performance.now();elapsed=0;return}
  elapsed+=delta;
  if(performance.now()-zeroSince>=3000&&elapsed>=3)nextSource('audio-only');
 };
 healthTimer=setInterval(check,100);
 check();
}
function playbackUrl(original,stage){
 if(stage===0||isVodUrl(original))return original;
 return `${stage===1?'/api/proxy2':'/api/proxy'}?${new URLSearchParams({url:original})}`;
}
function playerMessage(message){$('#moviePlayerMsg').textContent=message||'';$('#cinema').classList.toggle('has-player-message',!!message)}
function clearSourceTimer(){if(sourceTimer){clearTimeout(sourceTimer);sourceTimer=null}}
function nextSource(reason){
 if($('#cinema').hidden||sourceChanging)return;
 if(isDoomsday()){
  const v=$('#movieVideo');
  const hadAlreadyPlayed=doomsdayHasPlayed;
  sourceChanging=true;loadingClock();clearHealth();clearSourceTimer();
  if(hadAlreadyPlayed&&Number.isFinite(v.currentTime))resumePosition=v.currentTime;
  sourceStarted=false;v.pause();
  // Esgota os modos do mesmo servidor antes de reconectar em outro.
  if(reason!=='audio-only'&&proxyStage<2&&!isVodUrl(st.sources[sourceIndex])){playSource(sourceIndex,true,proxyStage+1);return;}
  // Na entrada e durante a reprodução, percorre os servidores e tenta
  // reconectar continuamente até uma fonte voltar.
  if(reason==='audio-only'){healthRecord(sourceIndex,proxyStage,reason);const next=st.sources.findIndex((_,i)=>i>sourceIndex&&!blocked(i,0));if(next>=0){playSource(next,true,0);return;}}
  scheduleDoomsdayRetry();
  return;
 }
 sourceChanging=true;loadingClock();clearHealth();clearSourceTimer();
 const v=$('#movieVideo');if(sourceStarted&&Number.isFinite(v.currentTime))resumePosition=v.currentTime;
 // Tenta os três modos da mesma fonte antes de avançar.
 if(reason!=='audio-only'&&proxyStage<2&&!isVodUrl(st.sources[sourceIndex])){playSource(sourceIndex,true,proxyStage+1);return;}
 healthRecord(sourceIndex,proxyStage,reason);
 for(let i=sourceIndex+1;i<st.sources.length;i++){
  if(blocked(i,0))continue;
  playSource(i,true,0);return;
 }
 v.pause();$('#sourceSelect').selectedIndex=-1;
 if(vodUnavailable===true){vodInterrupted=true;showMovieVodOutage();}
 else{playerMessage('Todos os servidores disponíveis falharam. Aguardando novas fontes para tentar novamente.');$('#cinema').classList.add('player-exhausted');}
 
}
function sortedPlayableEpisodes(){return [...st.episodes].filter(ep=>ep.sources?.dub?.length||ep.sources?.leg?.length).sort((a,b)=>a.season-b.season||a.episode-b.episode)}
function episodeLanguage(){return st.playLanguage||'dub'}
function startEpisode(ep){if(!ep)return;const currentVideo=$('#movieVideo');currentVideo.pause();const lang=episodeLanguage(),sources=ep.sources?.[lang]?.length?ep.sources[lang]:ep.sources?.[lang==='dub'?'leg':'dub']||[];if(!sources.length)return;st.currentEpisode=ep;openPlayer(sources,`${st.selected.title} · T${ep.season} E${ep.episode}`)}
function moveEpisode(delta){const eps=sortedPlayableEpisodes(),i=eps.findIndex(ep=>ep.season===st.currentEpisode?.season&&ep.episode===st.currentEpisode?.episode);if(i<0||!eps[i+delta])return;startEpisode(eps[i+delta])}
function updateEpisodeControls(){const series=!!st.currentEpisode,cinema=$('#cinema');cinema.classList.toggle('is-series',series);const eps=sortedPlayableEpisodes(),i=eps.findIndex(ep=>ep.season===st.currentEpisode?.season&&ep.episode===st.currentEpisode?.episode);$('#previousEpisode').disabled=!series||i<=0;$('#nextEpisode').disabled=!series||i<0||i===eps.length-1;$('#toggleEpisodeDrawer').disabled=!series;if(!series){cinema.classList.remove('drawer-open');$('#cinemaEpisodeDrawer').hidden=true;return}$('#drawerSeriesTitle').textContent=st.selected?.title||'Série';const seasons=[...new Set(eps.map(ep=>ep.season))];const select=$('#drawerSeason'),selected=Number(select.value);select.innerHTML=seasons.map(n=>`<option value="${n}">Temporada ${n}</option>`).join('');select.value=String(seasons.includes(selected)&&!$('#cinemaEpisodeDrawer').hidden?selected:st.currentEpisode.season);renderDrawerEpisodes()}
function renderDrawerEpisodes(){const season=Number($('#drawerSeason').value);$('#drawerEpisodeList').innerHTML=sortedPlayableEpisodes().filter(ep=>ep.season===season).map(ep=>`<button class="drawer-episode-item ${ep.season===st.currentEpisode?.season&&ep.episode===st.currentEpisode?.episode?'active':''}" data-drawer-season="${ep.season}" data-drawer-episode="${ep.episode}"><span class="ep-number">${ep.episode}</span><span><strong>Episódio ${ep.episode}</strong><small>${ep.season===st.currentEpisode?.season&&ep.episode===st.currentEpisode?.episode?'Reproduzindo':`${(ep.sources?.dub?.length||0)+(ep.sources?.leg?.length||0)} fontes`}</small></span></button>`).join('')}
function sourceOption(url,j){
 const name=isDoomsday()?'Servidor':'Fonte';
 const dub=st.selected?.sources?.dub?.includes(url),leg=st.selected?.sources?.leg?.includes(url);
 const language=isDoomsday()?(dub&&leg?' · DUB/LEG':dub?' · DUB':leg?' · LEG':' · Extra'):'';
 return `<option value="${j}">${name} ${j+1}${language}</option>`;
}
async function openPlayer(sources,label){
 castMovieMedia = null;
 void refreshVodGeneration();
 const session=++healthSession;sourceAttempt++;clearHealth();clearSourceTimer();sourceChanging=true;sourceStarted=false;loadingClock();$('#movieVideo').pause();
 // Doomsday: conserva as fontes antigas e inclui as novas de ambos os idiomas.
 const inputSources=isDoomsday()?[
   ...sources,
   ...(st.selected?.sources?.[st.playLanguage==='leg'?'dub':'leg']||[]),
   DOOMSDAY_R2_URL
 ]:sources;
 st.sources=[...new Set(inputSources.filter(u=>(/^https?:\/\//.test(u)||isVodUrl(u))&&(vodUnavailable!==true||!isVodUrl(u))))];
 if(isDoomsday()){doomsdayHasPlayed=false;hideDoomsdayReconnect();}
 if(!st.sources.length){
  if(vodUnavailable===true){
   vodInterrupted=sources.some(isVodUrl);
   $('#movieModal').hidden=true;$('#cinema').hidden=false;document.body.classList.add('watching-movie');
   $('#cinemaTitle').textContent=label;
   showMovieVodOutage();
   return;
  }
  alert('Não há uma fonte HTTPS disponível para este conteúdo. Consulte o provedor para uma URL compatível com navegador.');return;
 }
 $('#movieModal').hidden=true;$('#cinema').hidden=false;document.body.classList.add('watching-movie');document.body.style.overflow='hidden';
 $('#cinemaTitle').textContent=label;
 window.NacaumContinue?.start({title:st.selected?.title||label,type:st.selected?.type||'movie',category:st.selected?.category||(['anime','dorama','kids','novela'].includes(st.category)?st.category:st.selected?.type==='movie'?'movie':'series'),tmdbId:st.selected?.tmdbId||st.detail?.id||null,poster_path:st.detail?.poster_path||st.selected?.poster_path||'',episodeLabel:label.includes(' · T')?label.split(' · ').slice(1).join(' · '):'',season:st.currentEpisode?.season,episode:st.currentEpisode?.episode});$('#cinemaSub').textContent=st.category==='movie'?'Filme':st.category==='anime'?'Anime':st.category==='dorama'?'Dorama':'Série';
 $('#sourceSelect').innerHTML=st.sources.map(sourceOption).join('');
 $('#cinema').classList.remove('player-exhausted');updateEpisodeControls();resumePosition=null;health=new Set();healthIds=[];playerMessage('Consultando fontes…');const ids=await Promise.all(st.sources.map(healthHash)).catch(()=>[]);const result=await healthCall('lookup',ids);if(session!==healthSession||$('#cinema').hidden)return;healthIds=ids;health=new Set(result.blocked||[]);let first=isDoomsday()?0:st.sources.findIndex((_,i)=>!blocked(i,0));if(first>=0)playSource(first);else{const fallback=st.sources.findIndex((u,i)=>!u.startsWith('/api/vod-stream?')&&!blocked(i,1));if(fallback>=0)playSource(fallback,true,0);else{sourceAttempt++;clearHealth();clearSourceTimer();$('#movieVideo').pause();$('#sourceSelect').selectedIndex=-1;playerMessage('Fontes em cache de falhas. Selecione uma fonte para tentar novamente.');$('#cinema').classList.add('player-exhausted')}}
}
let castMovieMedia = null;
window.nacaumCastMedia = () => $('#cinema').hidden || sourceChanging || vodInterrupted || !castMovieMedia ? null : {...castMovieMedia, position: $('#movieVideo').currentTime || 0};
function playSource(index,auto=false,stage=0){
 if(index<0||index>=st.sources.length)return;
 if(vodUnavailable===true&&isVodUrl(st.sources[index])){showMovieVodOutage();return;}
 hideMovieVodOutage();
 sourceAttempt++;const attempt=sourceAttempt;sourceChanging=false;sourceStarted=false;sourceIndex=index;proxyStage=stage;if(isDoomsday())doomsdayLastAttemptAt=Date.now();loadingClock();clearSourceTimer();clearHealth();
 const originalUrl=st.sources[index],url=playbackUrl(originalUrl,stage),video=$('#movieVideo');
 castMovieMedia = {url:new URL(url,location.href).href,title:$('#cinemaTitle').textContent,live:false,contentType:/\.m3u8(?:[?#]|$)/i.test(originalUrl)?'application/x-mpegURL':/\.webm(?:[?#]|$)/i.test(originalUrl)?'video/webm':'video/mp4'};
 video.onerror=null;
 if(st.hls){st.hls.destroy();st.hls=null}
 video.pause();video.removeAttribute('src');video.load();
 $('#sourceSelect').value=String(index);$('#sourceLabel').textContent=`${isDoomsday()?'Servidor':'Fonte'} ${index+1}/${st.sources.length}`;
 $('#cinema').classList.remove('player-exhausted');
 playerMessage(`${['Acesso direto','Proxy2','Proxy principal'][stage]}: servidor ${index+1}/${st.sources.length}…`);
 // O tempo limite só detecta falhas iniciais; buffering posterior é tratado pelo próprio player.
 sourceTimer=setTimeout(()=>{if(attempt===sourceAttempt&&!sourceStarted)nextSource('timeout')},isDoomsday()?15000:16000);
 if(/\.m3u8(?:\?|$)/i.test(originalUrl)&&window.Hls?.isSupported()){
  st.hls=new Hls();st.hls.on(Hls.Events.ERROR,(_,e)=>{if(attempt===sourceAttempt&&e.fatal)nextSource('hls')});
  st.hls.loadSource(url);st.hls.attachMedia(video);
 }else video.src=url;
 video.onerror=()=>{if(attempt===sourceAttempt&&!$('#cinema').hidden&&video.error)nextSource('media')};
 const keepPaused=vodKeepPaused;vodKeepPaused=false;
 if(keepPaused)clearSourceTimer();
 const started=keepPaused?undefined:video.play();
 if(started?.catch)started.catch(e=>{
  if(attempt!==sourceAttempt)return;
  if(e.name==='NotAllowedError'){
   // Após reconexão automática, tenta tocar sem áudio quando o navegador exige gesto do usuário.
   video.muted=true;
   video.play().then(()=>playerMessage('Reprodução restabelecida sem áudio. Ative o som se desejar.'))
    .catch(()=>{clearSourceTimer();playerMessage('Toque em ▶ para iniciar a reprodução.');});
  } 
  else if(e.name!=='AbortError')nextSource('play');
 });
}
function closeCinema(){
 castMovieMedia = null;
 hideDoomsdayReconnect();document.getElementById('movieVodNotice')?.remove();
 hideMovieVodOutage();vodInterrupted=false;
 healthSession++;
 sourceAttempt++;clearSourceTimer();clearHealth();const v=$('#movieVideo');v.pause();v.removeAttribute('src');v.load();
 if(st.hls){st.hls.destroy();st.hls=null}
 if(document.fullscreenElement=== $('#cinema'))document.exitFullscreen?.().catch(()=>{});
 $('#cinema').hidden=true;$('#cinemaEpisodeDrawer').hidden=true;$('#cinema').classList.remove('drawer-open');document.body.classList.remove('watching-movie');document.body.style.overflow='';playerMessage('');
}
function bindGrid(grid){grid.addEventListener('click',e=>{const b=e.target.closest('[data-key]');if(!b)return;const i=st.items.find(x=>x.key===b.dataset.key);if(i)openItem(i)})}
['#moviesGrid','#homeGrid','#trendingGrid'].forEach(s=>{const el=$(s);if(el)bindGrid(el)});
document.querySelectorAll('[data-category]').forEach(b=>b.addEventListener('click',()=>{if(location.search)history.replaceState(null,'',location.pathname);loadCategory(b.dataset.category)}));
const normTitle=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
let searchTimer=0,searchVersion=0;
if($('#movieSearch')) $('#movieSearch').oninput=e=>{clearTimeout(searchTimer);const q=e.target.value.trim(),v=++searchVersion;if(q.length<2){st.query='';render(true);return}searchTimer=setTimeout(async()=>{try{metadataIndex ||=await window.nacaumCatalog();if(v!==searchVersion)return;const searchPool=['anime','dorama','kids','novela'].includes(st.category)?(await api({category:st.category})).items:metadataIndex.filter(x=>st.category==='home'||x.type===(st.category==='series'?'series':st.category));const matches=searchPool.filter(x=>VodIdentity.names(x).some(n=>normTitle(n).includes(normTitle(q)))).slice(0,240);st.query='';st.items=matches.map((x,n)=>({...x,key:`search-${n}`,category:st.category==='anime'||st.category==='dorama'?st.category:x.category,hasDub:false,hasLeg:false,sources:{dub:[],leg:[]}}));for(const i of st.items)cache.set(keyOf(i),{poster_path:i.poster_path,genres:(i.genres||[]).map(name=>({name}))});$('#homeSections').hidden=true;$('#catalogSection').hidden=false;$('#statusText').textContent=`Resultados para ${q}`;render(true)}catch(err){$('#statusText').textContent='Falha na pesquisa'}},250)};

if($('#movieSort')) $('#movieSort').onchange=e=>{st.sort=e.target.value;if(st.category!=='home')render(true)};
if($('#moreMovies')) $('#moreMovies').onclick=()=>render();
$('#movieModal').onclick=e=>{if(e.target.closest('[data-close]'))closeModal();const p=e.target.closest('[data-play]');if(p&&st.selected){st.currentEpisode=null;st.playLanguage=p.dataset.play;openPlayer(st.selected.sources[p.dataset.play]||[],st.detail?.title||st.selected.title)}if(e.target.closest('#favoriteItem')&&st.selected){const k=favKey({...st.selected,tmdbId:st.selected.tmdbId||st.detail?.id});st.selected.tmdbId ||= st.detail?.id;favorites.has(k)?favorites.delete(k):favorites.add(k);updateFavoriteStore(st.selected,st.detail);$('#favoriteItem').textContent=favorites.has(k)?'♥ Favoritado':'♡ Favoritar'}if(e.target.closest('#watchFirst')&&st.episodes.length){const ep=st.episodes[0];st.playLanguage=ep.sources.dub.length?'dub':'leg';startEpisode(ep)}const epBtn=e.target.closest('[data-episode]');if(epBtn){const ep=st.episodes.find(x=>x.season===Number(epBtn.dataset.season)&&x.episode===Number(epBtn.dataset.episode));const lang=$('#langSelect')?.value||'dub';if(ep){st.playLanguage=lang;startEpisode(ep)}}};
$('#backCinema').onclick=closeCinema;
$('#playPause').onclick=()=>{const v=$('#movieVideo');v.paused?v.play().catch(()=>{}):v.pause()};
$('#rewind').onclick=()=>{if(!sourceStarted)return;const v=$('#movieVideo');v.currentTime=Math.max(0,v.currentTime-10)};
$('#forward').onclick=()=>{if(!sourceStarted)return;const v=$('#movieVideo');if(Number.isFinite(v.duration))v.currentTime=Math.min(v.duration,v.currentTime+10)};
$('#previousEpisode').onclick=()=>moveEpisode(-1);
$('#nextEpisode').onclick=()=>moveEpisode(1);
$('#toggleEpisodeDrawer').onclick=()=>{const drawer=$('#cinemaEpisodeDrawer');drawer.hidden=!drawer.hidden;$('#cinema').classList.toggle('drawer-open',!drawer.hidden);if(!drawer.hidden)updateEpisodeControls()};
$('#closeEpisodeDrawer').onclick=()=>{$('#cinemaEpisodeDrawer').hidden=true;$('#cinema').classList.remove('drawer-open')};
$('#drawerSeason').onchange=renderDrawerEpisodes;
$('#drawerEpisodeList').onclick=e=>{const b=e.target.closest('[data-drawer-episode]');if(!b)return;const ep=st.episodes.find(ep=>ep.season===Number(b.dataset.drawerSeason)&&ep.episode===Number(b.dataset.drawerEpisode));if(ep)startEpisode(ep)};
const volumeSlider=$('#volumeSlider');volumeSlider.oninput=e=>{const v=$('#movieVideo');v.volume=Number(e.target.value)/100;v.muted=v.volume===0;syncVolumeIcon()};
function syncVolumeIcon(){const v=$('#movieVideo');$('#mute').innerHTML=v.muted||v.volume===0?'<i data-lucide="volume-x"></i>':'<i data-lucide="volume-2"></i>';volumeSlider.value=String(Math.round(v.volume*100));window.lucide?.createIcons()}
$('#mute').onclick=()=>{const v=$('#movieVideo');v.muted=!v.muted;syncVolumeIcon()};
$('#sourceSelect').onchange=e=>{if(sourceStarted)resumePosition=$('#movieVideo').currentTime||0;playSource(Number(e.target.value),false,0)};
$('#fullscreen').onclick=()=>{const c=$('#cinema');document.fullscreenElement?document.exitFullscreen?.():c.requestFullscreen?.().catch(()=>{})};
$('#pip').onclick=()=>$('#movieVideo').requestPictureInPicture?.().catch(()=>{});
$('#movieVideo').onloadedmetadata=()=>{if(sourceChanging||$('#cinema').hidden||skipMaintenanceClip())return;const v=$('#movieVideo');const entry=window.NacaumContinue?.read().find(x=>x.title===st.selected?.title&&x.type===(st.selected?.type||'movie')&&(st.currentEpisode==null?(x.episode==null):(Number(x.episode)===Number(st.currentEpisode.episode)&&Number(x.season)===Number(st.currentEpisode.season))));const pos=resumePosition??entry?.position??0;resumePosition=pos;if(pos>0&&Number.isFinite(v.duration)&&pos<v.duration){try{v.currentTime=pos}catch{}}};
$('#movieVideo').onloadeddata=()=>{if(!$('#cinema').hidden&&!skipMaintenanceClip())watchHealth(sourceAttempt)};
$('#movieVideo').onplaying=()=>{if(!$('#cinema').hidden)watchHealth(sourceAttempt)};

let lastContinueSave=0;$('#movieVideo').ontimeupdate=()=>{const v=$('#movieVideo');if(sourceStarted&&Date.now()-lastContinueSave>5000&&st.selected&&v.currentTime>0){lastContinueSave=Date.now();window.NacaumContinue?.save({title:st.selected.title,type:st.selected.type||'movie',category:st.selected.category||(['anime','dorama','kids','novela'].includes(st.category)?st.category:st.selected.type==='movie'?'movie':'series'),tmdbId:st.selected.tmdbId||st.detail?.id||null,season:st.currentEpisode?.season,episode:st.currentEpisode?.episode,poster_path:st.detail?.poster_path||st.selected.poster_path||'',position:v.currentTime,duration:Number.isFinite(v.duration)?v.duration:0,episodeLabel:$('#cinemaTitle').textContent.split(' · ').slice(1).join(' · ')})}syncClock()};
$('#movieVideo').onended=()=>{if(!skipMaintenanceClip()&&st.selected)window.NacaumContinue?.remove(st.selected.title,st.selected.type||'movie')};
$('#movieVideo').ondurationchange=()=>{if(!$('#cinema').hidden)skipMaintenanceClip()};$('#movieVideo').onplay=()=>{$('#playPause').innerHTML='<i data-lucide="pause"></i>';window.lucide?.createIcons()};
$('#movieVideo').onpause=()=>{$('#playPause').innerHTML='<i data-lucide="play"></i>';window.lucide?.createIcons()};
$('#seek').oninput=e=>{if(!sourceStarted)return;const v=$('#movieVideo');if(Number.isFinite(v.duration))v.currentTime=Number(e.target.value)*v.duration/100};
$('#movieVideo').onclick=()=>{$('#cinema').classList.toggle('show-controls')};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(document.querySelector('.nacaum-cast-dialog[open]'))return;if(!$('#cinema').hidden){if(!document.fullscreenElement)closeCinema()}else closeModal()}});
const letters=$('#letters');if(letters)for(const l of ['#',...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']){const b=document.createElement('button');b.textContent=l;b.dataset.letter=l;b.onclick=()=>loadCategory(st.category,l);letters.appendChild(b)}
const params=new URLSearchParams(location.search);const initialCategory=params.get('category');const initialLetter=params.get('letter')||'A';const initialTitle=params.get('title');
async function startInitialCatalog(){await refreshVodGeneration();
if($('#movieSearch')&&initialCategory&&['movie','series','anime','dorama','kids','novela'].includes(initialCategory)){loadCategory(initialCategory,initialLetter).then(async()=>{if(initialTitle){let item=st.items.find(x=>VodIdentity.names(x).some(n=>normTitle(n)===normTitle(initialTitle)));if(!item){metadataIndex ||=await window.nacaumCatalog();const m=metadataIndex.find(x=>(['anime','dorama','kids','novela'].includes(initialCategory)||x.type===(initialCategory==='series'?'series':initialCategory))&&VodIdentity.names(x).some(n=>normTitle(n)===normTitle(initialTitle)));if(m){item={...m,key:'direct',sources:{dub:[],leg:[]}};st.items.push(item)}}if(item)openItem(item)}})}else if($('#movieSearch')) loadCategory('home');
}

// Permite que os carrosséis abram o perfil sem recarregar a página.
window.nacaumOpenCatalogItem=async function(entry){const i={...entry,type:entry.type==='movie'?'movie':'tv',category:entry.category||entry.type,key:'shelf-'+Math.random().toString(36).slice(2),sources:entry.sources||{dub:[],leg:[]}};st.category=i.category||'home';await openItem(i)};


window.nacaumResume=async function(entry){
  const category=entry.category|| (entry.type==='movie'?'movie':'series');
  let index=metadataIndex;
  if(!index)index=metadataIndex=await window.nacaumCatalog().catch(()=>[]);
  const normal=normTitle(entry.title);
  const matched=index.find(x=>(x.type===entry.type||(entry.type==='tv'&&x.type==='series'))&&(entry.tmdbId&&String(x.tmdbId)===String(entry.tmdbId)||normTitle(x.title)===normal));
  const item={...matched,...entry,type:entry.type==='movie'?'movie':'tv',category,key:'resume-'+Date.now(),sources:matched?.sources||{dub:[],leg:[]}};
  st.items.push(item);
  await openItem(item);
  if(item.type==='movie'){
    const button=document.querySelector('#movieDetails [data-play="dub"]')||document.querySelector('#movieDetails [data-play="leg"]');
    if(button)button.click();
  }else{
    const season=Number(entry.season),episode=Number(entry.episode);
    if(Number.isFinite(season)&&Number.isFinite(episode)&&st.episodes.length){
      const ep=st.episodes.find(x=>x.season===season&&x.episode===episode);
      if(ep){st.currentEpisode=ep;const sources=ep.sources?.dub?.length?ep.sources.dub:ep.sources?.leg||[];if(sources.length)openPlayer(sources,`${item.title} · T${season}E${episode}`)}
    }
  }
};

// Prévia de catálogo exibida no banner principal por preview-hero.js.


// Checagem de validade do VOD (60 s): interrompe, remove e restaura fontes sem recarregar a página.
function movieVodNotice(message){
 let el=document.getElementById('movieVodNotice');
 if(!el){el=document.createElement('div');el.id='movieVodNotice';el.setAttribute('role','status');$('#cinema').append(el);}
 el.textContent=message;
 clearTimeout(movieVodNotice.timer);movieVodNotice.timer=setTimeout(()=>el.remove(),10000);
}
function showMovieVodOutage(){
 document.getElementById('movieVodNotice')?.remove();
 const cinema=$('#cinema');
 let overlay=document.getElementById('movieVodOutage');
 if(!overlay){
  overlay=document.createElement('div');overlay.id='movieVodOutage';overlay.className='nacaum-movie-vod-outage';overlay.setAttribute('role','status');
  overlay.innerHTML='<span class="nacaum-movie-vod-icon">⚠</span><strong>Transmissão temporariamente indisponível</strong><p>O Naçaum TV está passando por instabilidades nos servidores deste filme ou episódio.</p><small>Seu progresso será preservado. Aguardando restabelecimento…</small>';
  cinema.append(overlay);
 }
 overlay.hidden=false;
 cinema.classList.add('vod-outage','player-exhausted');
 $('#sourceSelect').innerHTML='';$('#sourceLabel').textContent='Servidor indisponível';
 playerMessage('Servidor VOD indisponível. O Naçaum TV verificará o serviço automaticamente.');
}
function hideMovieVodOutage(){
 document.getElementById('movieVodOutage')?.remove();
 $('#cinema').classList.remove('vod-outage');
}
function removeInvalidVod(){
 window.nacaumVodValid=false;
 const video=$('#movieVideo'),wasPlaying=!$('#cinema').hidden;
 const selectedSource=st.sources[sourceIndex];
 const active=wasPlaying&&isVodUrl(selectedSource);
 const previousPos=Number.isFinite(video.currentTime)?video.currentTime:0;
 if(active){
  resumePosition=previousPos||resumePosition;
  vodKeepPaused=video.paused&&sourceStarted;
  if(st.selected&&previousPos>0)window.NacaumContinue?.save({title:st.selected.title,type:st.selected.type||'movie',category:st.selected.category||st.category,tmdbId:st.selected.tmdbId||st.detail?.id||null,season:st.currentEpisode?.season,episode:st.currentEpisode?.episode,position:previousPos,duration:Number.isFinite(video.duration)?video.duration:0,poster_path:st.detail?.poster_path||st.selected.poster_path||''});
 }
 st.sources=st.sources.filter(url=>!isVodUrl(url));
 if(wasPlaying&&!active){
  sourceIndex=Math.max(0,st.sources.indexOf(selectedSource));
  $('#sourceSelect').innerHTML=st.sources.map(sourceOption).join('');
  $('#sourceSelect').value=String(sourceIndex);
 }
 if(st.selected){st.selected.sources=stripVodSources(st.selected.sources);}
 for(const ep of st.episodes)ep.sources=stripVodSources(ep.sources);
 if(st.items.length){st.items=st.items.filter(x=>!x.vodNew);if($('#catalogSection')&&!$('#catalogSection').hidden)render(true);}
 metadataIndex=null;window.nacaumInvalidateCatalog?.();
 window.dispatchEvent(new CustomEvent('nacaum-vod-status',{detail:{valid:false}}));
 if(active){
  healthSession++;sourceAttempt++;clearSourceTimer();clearHealth();
  if(st.hls){st.hls.destroy();st.hls=null;}
  video.pause();video.removeAttribute('src');video.load();
  $('#sourceSelect').innerHTML=st.sources.map(sourceOption).join('');
  if(st.sources.length){
   vodInterrupted=false;
   movieVodNotice('O Naçaum TV está passando por instabilidades neste servidor. Alternando para outra fonte.');
   playSource(0,true,0);
  }else{
   vodInterrupted=true;showMovieVodOutage();
  }
 }
 if(st.episodes.length&&st.currentEpisode)updateEpisodeControls();
}
async function recoverMovieVod(){
 if(vodRecoveryBusy||$('#cinema').hidden||!st.selected)return;
 vodRecoveryBusy=true;
 const title=st.selected.title,episodeKey=st.currentEpisode?`${st.currentEpisode.season}:${st.currentEpisode.episode}`:null;
 const selected=st.selected,oldSource=st.sources[sourceIndex],video=$('#movieVideo');
 const needsRestart=vodInterrupted||$('#cinema').classList.contains('player-exhausted')||!st.sources.length||!sourceStarted;
 try{
  let refreshed=[];
  const lang=st.playLanguage||'dub';
  if(episodeKey){
   const result=await api({category:selected.category||'series',episodes:title,tmdbId:selected.tmdbId||''});
   const episodes=result.episodes||[];
   const ep=episodes.find(x=>`${x.season}:${x.episode}`===episodeKey);
   if(ep){
    st.currentEpisode=ep;
    st.episodes=episodes;
    refreshed=[...(ep.sources?.[lang]||[]),...(ep.sources?.[lang==='dub'?'leg':'dub']||[])];
   }
  }else{
   const complete=await movieSources(selected);
   selected.sources=complete;
   refreshed=[...(complete?.[lang]||[])];
   if(!refreshed.length)refreshed=[...(complete?.[lang==='dub'?'leg':'dub']||[])];
  }
  if(vodUnavailable===true||$('#cinema').hidden||st.selected!==selected||title!==selected.title||
     (st.currentEpisode?`${st.currentEpisode.season}:${st.currentEpisode.episode}`:null)!==episodeKey)return;
  const external=st.sources.filter(url=>!isVodUrl(url));
  const all=[...new Set([...external,...refreshed.filter(url=>/^(https?:\/\/|\/api\/vod-stream\?)/i.test(url))])];
  if(!all.length)return;
  st.sources=all;
  $('#sourceSelect').innerHTML=all.map(sourceOption).join('');
  const index=oldSource?all.indexOf(oldSource):-1;
  healthIds=await Promise.all(all.map(healthHash));health=new Set();
  if(!needsRestart&&index>=0){
   sourceIndex=index;
   $('#sourceSelect').value=String(index);
   $('#sourceLabel').textContent=`Fonte ${index+1}/${all.length}`;
   vodInterrupted=false;
   hideMovieVodOutage();
   return; // Não corta a fonte externa que já está reproduzindo normalmente.
  }
  // Se nenhuma fonte funcionava, prioriza o VOD recém-restabelecido.
  const restored=all.findIndex(isVodUrl),first=needsRestart&&restored>=0?restored:0;
  vodInterrupted=false;
  hideMovieVodOutage();$('#cinema').classList.remove('player-exhausted');
  playSource(first,true,0);
 }catch(e){console.warn('[VOD] Fontes serão verificadas novamente:',e.message)}
 finally{vodRecoveryBusy=false}
}
async function refreshVodGeneration(){
 if(vodGenerationBusy)return;
 vodGenerationBusy=true;
 try{
  const r=await fetch('/api/stream-generation?kind=vod',{cache:'no-store'});
  if(!r.ok)throw Error('Status VOD indisponível');
  const d=await r.json();
  if(d.valid!==true){
   if(vodUnavailable!==true){vodUnavailable=true;vodGeneration=null;removeInvalidVod();}
   return;
  }
  const wasUnavailable=vodUnavailable===true,previous=vodGeneration;
  window.nacaumVodValid=true;vodUnavailable=false;vodGeneration=d.version||null;vodConfirmedAt=Number(d.confirmedAt)||Date.now();
  if(wasUnavailable){
   metadataIndex=null;window.nacaumInvalidateCatalog?.();
   if(!$('#movieModal').hidden&&$('#cinema').hidden&&st.selected){void openItem(st.selected);}

   window.dispatchEvent(new CustomEvent('nacaum-vod-status',{detail:{valid:true}}));
   await recoverMovieVod();
   if(st.category!=='home'&&$('#cinema').hidden)void loadCategory(st.category,st.letter);
   else if(st.category==='home')window.nacaumRenderDiscover?.('home');
   return;
  }
  if(!$('#cinema').hidden&&(vodInterrupted||$('#cinema').classList.contains('player-exhausted'))){await recoverMovieVod();return;}
  if(!previous||previous===vodGeneration||$('#cinema').hidden||!isVodUrl(st.sources[sourceIndex]))return;
  const v=$('#movieVideo');if(sourceStarted&&Number.isFinite(v.currentTime))resumePosition=v.currentTime;
  vodKeepPaused=v.paused&&sourceStarted;health=new Set();playSource(sourceIndex,true,0);
 }catch(e){
  console.warn('[VOD] Verificação temporariamente indisponível:',e.message);
  if(vodUnavailable!==true && Date.now()-vodConfirmedAt>=600000){vodUnavailable=true;vodGeneration=null;removeInvalidVod();}
 }finally{vodGenerationBusy=false;}
}
void startInitialCatalog();
setInterval(refreshVodGeneration,60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshVodGeneration()});
