const $ = (s) => document.querySelector(s);
const state = {
  channels: [],
  guide: {},
  selected: null,
  category: "Todos",
  favorites: new Set(JSON.parse(localStorage.getItem("nacaum-favs") || "[]")),
  hls: null,
  sourceIndex: 0,
  retrying: false,
  videoCheckTimer: null
};

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function buildStreamUrl(source,stage=0) {
  if(isVouVer(source))stage=1;
  if(stage===0||!/^https?:\/\//i.test(source.url))return source.url;
  const params=new URLSearchParams({url:source.url});
  if(source.referer)params.set('referer',source.referer);
  if(source.userAgent)params.set('ua',source.userAgent);
  return `${stage===1?'/api/proxy2':'/api/proxy'}?${params}`;
}

async function loadChannels() {
  try {
    const response = await fetch("/api/channels?noVod=1", {cache:"no-store"});
    if (!response.ok) throw new Error("Falha ao carregar canais");
    state.channels = (await response.json()).filter(c=>!hiddenLiveChannel(c));
    baseChannelIds = new Set(state.channels.map(c=>c.id));
    void refreshProgramGuide();
    $("#channelCount").textContent = `${state.channels.length} canal(is)`;
    renderFilters();
    renderChannels();

    // Verifica se veio algum canal direto pela URL (ex: #band ou #premiere)
    if (!checkUrlChannel()) {
      const last = localStorage.getItem("nacaum-last-channel");
      const initial = state.channels.find(c => c.id === last) || state.channels[0];
      if (initial) selectChannel(initial.id);
    }
    // Saimo fica disponível mesmo que o VOD esteja fora; não aguarda 8 mil fontes.
    void refreshLiveCredentials();
  } catch (error) {
    $("#channelList").innerHTML = `<div class="empty">${escapeHtml(error.message)}.</div>`;
    $("#channelCount").textContent = "Sem canais";
  }
}

function checkUrlChannel() {
  const hash = window.location.hash.replace("#", "").trim();
  if (!hash || hash === "ao-vivo" || hash === "inicio" || hash === "eventos" || hash === "favoritos" || hash === "on-demand") {
    return false;
  }

  // Tenta achar o canal pelo ID exato ou por correspondência no nome/slug
  const target = hash.toLowerCase();
  const found = state.channels.find(c => 
    c.id.toLowerCase() === target || 
    c.name.toLowerCase().includes(target) ||
    c.id.toLowerCase().includes(target)
  );

  if (found) {
    selectChannel(found.id);
    // Dá um scroll automático até a seção ao vivo para comodidade
    setTimeout(() => {
      document.querySelector("#ao-vivo")?.scrollIntoView({ behavior: "smooth" });
    }, 200);
    return true;
  }
  return false;
}

function renderFilters() {
  const cats = ["Todos", "Favoritos", ...new Set(state.channels.map((c) => c.category || "Outros"))];
  $("#categoryFilters").innerHTML = cats
    .map((c) => `<button class="filter ${c === state.category ? "active" : ""}" data-category="${escapeHtml(c)}">${escapeHtml(c)}</button>`)
    .join("");
  $("#categoryFilters").querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      state.category = b.dataset.category;
      renderFilters();
      renderChannels();
    })
  );
}

let renderGeneration = 0;
const yieldUI = () => new Promise(resolve => setTimeout(resolve, 16));
function matchesChannel(c) {
  const term = $("#channelSearch").value.trim().toLocaleLowerCase("pt-BR");
  return (state.category === "Todos" || (state.category === "Favoritos" && state.favorites.has(c.id)) || (c.category || "Outros") === state.category) && `${c.name} ${c.category || ""}`.toLocaleLowerCase("pt-BR").includes(term);
}
function programProgress(p, now=Date.now()) {
  if (!p || !Number.isFinite(Number(p.start)) || !Number.isFinite(Number(p.end)) || p.end<=p.start || now<p.start || now>=p.end) return null;
  return Math.max(0,Math.min(100,(now-p.start)/(p.end-p.start)*100));
}
function channelMarkup(c) {
  const program=currentProgram(c), progress=programProgress(program);
  return `<div class="channel-item ${state.selected === c.id ? "selected" : ""}" data-id="${escapeHtml(c.id)}" style="content-visibility:auto;contain-intrinsic-size:auto 64px">
    <div class="channel-logo">${c.logo ? `<img src="${escapeHtml(c.logo)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : "NTV"}</div>
    <div class="channel-info"><strong>${escapeHtml(c.name)}</strong><small>${escapeHtml(program?.title || c.category || "Outros")}</small><span class="channel-program-progress" ${progress===null?'hidden':''} role="progressbar" aria-label="Progresso do programa" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(progress??0)}"><span style="width:${progress??0}%"></span></span></div>
    <button class="fav ${state.favorites.has(c.id) ? "on" : ""}" data-fav="${escapeHtml(c.id)}" aria-label="Favoritar">${state.favorites.has(c.id) ? "♥" : "♡"}</button></div>`;
}
let visibleChannels=[], renderedCount=0;
function appendVisibleChannels(){
 const host=$('#channelList');
 if(renderedCount>=visibleChannels.length)return;
 const end=Math.min(renderedCount+60,visibleChannels.length);
 host.insertAdjacentHTML('beforeend',visibleChannels.slice(renderedCount,end).map(channelMarkup).join(''));
 renderedCount=end;
}
function renderChannels(){
 const host=$('#channelList'),top=host.scrollTop;
 const term=$('#channelSearch').value.trim().toLocaleLowerCase('pt-BR');
 visibleChannels=state.channels.filter(c=>(state.category==='Todos'||(state.category==='Favoritos'&&state.favorites.has(c.id))||(c.category||'Outros')===state.category)&&`${c.name} ${c.category||''}`.toLocaleLowerCase('pt-BR').includes(term));
 $('#visibleCount').textContent=visibleChannels.length;
 const keep=Math.min(visibleChannels.length,Math.max(60,Math.ceil(top/50)+60));
 host.innerHTML=visibleChannels.length?'':'<div class="empty">Nenhum canal encontrado.</div>';
 renderedCount=0;while(renderedCount<keep)appendVisibleChannels();host.scrollTop=top;
}
$('#channelList').addEventListener('scroll',()=>{const h=$('#channelList');if(h.scrollHeight-h.scrollTop-h.clientHeight<400)appendVisibleChannels();},{passive:true});
$("#channelList").addEventListener('click', e => {
  const btn=e.target.closest('[data-fav]');
  if(btn){const id=btn.dataset.fav;state.favorites.has(id)?state.favorites.delete(id):state.favorites.add(id);localStorage.setItem('nacaum-favs',JSON.stringify([...state.favorites]));btn.classList.toggle('on',state.favorites.has(id));btn.textContent=state.favorites.has(id)?'♥':'♡';if(state.category==='Favoritos')renderChannels();return;}
  const item=e.target.closest('.channel-item');if(item){history.replaceState(null,'',`#${item.dataset.id}`);selectChannel(item.dataset.id);}
});
const priorityPending = new Map(), priorityDone = new Map();
let additionalComplete = false;
function appendLiveSources(channel, sources) {
  const seen = new Set(channel.sources.map(s=>vouverStreamId(s)||s.url));
  for(const source of sources){
    if(liveVodValid!==true&&isVouVer(source))continue;
    const id=vouverStreamId(source), key=id||source.url;
    if(seen.has(key))continue;
    if(id&&liveLatestSources?.[id])source.url=liveLatestSources[id];
    channel.sources.push(source);seen.add(key);
  }
}
function prioritizeChannel(channel){
  if(liveVodValid!==true||additionalComplete||priorityPending.has(channel.id)||Date.now()-(priorityDone.get(channel.id)||0)<60000)return;
  const task=(async()=>{
    try{
      const r=await fetch('/api/channel-sources?id='+encodeURIComponent(channel.id));
      if(!r.ok)return;
      const data=await r.json();if(!Array.isArray(data.sources))return;
      const current=state.channels.find(c=>c.id===channel.id);if(!current)return;
      appendLiveSources(current,data.sources);priorityDone.set(channel.id,Date.now());
      if(state.selected===channel.id)renderSourceButtons(current);
    }catch(e){console.warn('[fontes prioritárias]',e.message)}
    finally{priorityPending.delete(channel.id)}
  })();priorityPending.set(channel.id,task);
}
let additionalFetchGeneration=0;
async function loadAdditionalChannels({noVod=false}={}){
 const generation=++additionalFetchGeneration;
 try {
  const r=await fetch('/api/channels'+(noVod?'?noVod=1':''),{cache:'no-store'});
  if(!r.ok)throw Error('HTTP '+r.status);
  const all=await r.json();if(!Array.isArray(all))throw Error('Catálogo inválido');
  const partial=r.headers.get('X-Catalog-Partial')==='1';
  if(partial){noVod=true;additionalComplete=false;}
  if(generation!==additionalFetchGeneration)return;
  const old=new Map(state.channels.map(c=>[c.id,c]));
  
  const next=[];
  for(let i=0;i<all.length;i+=100){
   if(generation!==additionalFetchGeneration)return;
   for(const incoming of all.slice(i,i+100)){
    if(hiddenLiveChannel(incoming))continue;
    const sources=(incoming.sources||[]).filter(s=>liveVodValid!==false||!isVouVer(s));
    if(!sources.length&&!baseChannelIds.has(incoming.id))continue;
    const present=old.get(incoming.id);
    if(present){
     // No passo sem VOD não remova fontes VouVer já carregadas.
     const preserved=noVod&&liveVodValid===true?(present.sources||[]).filter(isVouVer):[];
     next.push({...present,name:incoming.name,category:incoming.category,logo:incoming.logo,sources:[...sources,...preserved]});
    }else next.push({...incoming,sources});
   }
   await yieldUI();
  }
  if(generation!==additionalFetchGeneration)return;
  if(noVod&&liveVodValid===true){
   const incomingIds=new Set(next.map(c=>c.id));
   for(const c of state.channels)if(!incomingIds.has(c.id)&&(c.sources||[]).some(isVouVer))next.push(c);
  }
  // Uma invalidação que ocorra durante a resposta nunca pode recolocar uma fonte VOD.
  if(liveVodValid===false){
   for(let i=next.length-1;i>=0;i--){
    next[i].sources=next[i].sources.filter(s=>!isVouVer(s));
    if(!next[i].sources.length&&!baseChannelIds.has(next[i].id))next.splice(i,1);
   }
  }
  // Mantém o último ID selecionado, inclusive durante a queda de um canal só-VOD.
  const previousSource=state.activeLiveSource?.channelId===state.selected?state.activeLiveSource.source:null;
  state.channels=next;
  const current=state.channels.find(c=>c.id===state.selected);
  if(current){
   const idx=previousSource?current.sources.findIndex(s=>sameLiveSource(s,previousSource)):-1;
   if(idx>=0)state.sourceIndex=idx;
   else if(state.sourceIndex>=current.sources.length)state.sourceIndex=0;
  }
  if(!noVod)additionalComplete=liveVodValid===true&&all.some(c=>c.sources?.some(isVouVer));
  $('#channelCount').textContent=`${state.channels.length} canal(is)`;
  renderFilters();renderChannels();
  if(liveLatestSources)applyLiveRenewal(liveLatestSources);
  if(current&&previousSource&&isVouVer(previousSource)){
   const idx=current.sources.findIndex(s=>sameLiveSource(s,previousSource));
   if(idx>=0&&current.sources[idx].url!==previousSource.url){state.sourceIndex=idx;state.retrying=false;playCurrentSource(current,1);}
  }
  if(current){renderSourceButtons(current);updateProgramGuide(current);const label=document.getElementById('playingCategory');if(label)label.textContent=currentProgram(current)?.title||'Programação indisponível';}
  // Em falha não aguarde um clique no player: volte à primeira fonte e rode a lista.
  if(current&&current.sources.length&&(outageChannelId===current.id||state.liveExhausted||(previousSource&&!current.sources.some(s=>sameLiveSource(s,previousSource))))){
   outageChannelId=null;state.liveExhausted=false;state.sourceIndex=0;state.retrying=false;
   playCurrentSource(current);
  }
  if(!current&&outageChannelId===state.selected)showLiveVodOutage();
 }catch(e){console.warn('[catálogo adicional]',e.message)}
}

function selectChannel(id) {
  const channel = state.channels.find((c) => c.id === id);
  if (!channel) return;
  if(outageChannelId&&outageChannelId!==id){outageChannelId=null;document.getElementById('liveVodOutage')?.remove();}
  state.selected = id;
  outageChannelId=null;state.liveExhausted=false;
  prioritizeChannel(channel);
  showSportsChannelNotice(channel);
  localStorage.setItem("nacaum-last-channel", id);
  state.sourceIndex = 0;
  state.retrying = false;
  $("#channelList").querySelectorAll(".channel-item.selected").forEach(el=>el.classList.remove("selected"));
  $("#channelList").querySelectorAll(".channel-item").forEach(el=>{if(el.dataset.id===id)el.classList.add("selected")});
  $("#playingName").textContent = channel.name;
  $("#playingCategory").textContent = currentProgram(channel)?.title || "Programação indisponível";
  renderSourceButtons(channel);
  updateProgramGuide(channel);
  playCurrentSource(channel);
}

function renderSourceButtons(channel) {
  const bar = $("#sourceSelectorBar");
  const container = $("#sourceButtons");
  const sources = channel.sources || [];

  if (sources.length <= 1) {
    bar.style.display = "none";
    return;
  }

  bar.style.display = "flex";
  container.innerHTML = sources.map((s, idx) => {
    const label = s.quality || `Servidor ${idx + 1}`;
    const isActive = idx === state.sourceIndex;
    return `<button class="source-btn ${isActive ? "active" : ""}" data-index="${idx}" style="padding: 4px 10px; font-size: 12px; border-radius: 4px; border: 1px solid ${isActive ? '#22c55e' : '#334155'}; background: ${isActive ? '#166534' : '#1e293b'}; color: #fff; cursor: pointer;">${escapeHtml(label)}</button>`;
  }).join("");

  container.querySelectorAll(".source-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      state.sourceIndex = Number(btn.dataset.index);
      state.retrying = false;
      renderSourceButtons(channel);
      playCurrentSource(state.channels.find(c=>c.id===channel.id)||channel,isVouVer(sources[state.sourceIndex])?1:0);
    });
  });
}

function clearTimers() {
  if (state.videoCheckTimer) {
    clearTimeout(state.videoCheckTimer);
    state.videoCheckTimer = null;
  }
  if(state.videoWatchInterval){clearInterval(state.videoWatchInterval);state.videoWatchInterval=null;}
}

function isCrmLive(source) {
  try { const u = new URL(source.url); return u.hostname === 'crm1.cc' && u.pathname.startsWith('/live/'); } catch { return false; }
}

function stopCrmPlayer() {
  state.crmCleanup?.();
  state.crmCleanup = null;
  if (state.crmPlayer) { try { state.crmPlayer.remove(); } catch {} state.crmPlayer = null; }
  document.getElementById('crmPlayerHost')?.remove();
  document.body.classList.remove('crm-player-active');
  $('#video').style.removeProperty('display');
}

function liveSourceEligible(s,stage){
  if(isVouVer(s))return liveVodValid!==false&&stage===1;
  return stage===0||/^https?:\/\//i.test(s.url);
}
function liveLoading(show){const el=document.getElementById("liveLoading");if(el)el.hidden=!show;}
function playCurrentSource(channel,stage=0) {
  liveLoading(false);
  const epoch=state.playEpoch=(state.playEpoch||0)+1;
  state.liveExhausted=false;
  document.getElementById('liveVodOutage')?.remove();
  const video = $("#video");
  const placeholder = $("#playerPlaceholder");
  const message = $("#playerMessage");
  const sources = channel.sources || [];

  clearTimers();
  stopCrmPlayer();
  if (state.hls) {
    state.hls.destroy();
    state.hls = null;
  }
  video.onerror=null;
  video.pause();
  video.removeAttribute("src");
  video.load();
  document.getElementById('liveVodOutage')?.remove();

  state.activeLiveSource=null;
  if(liveVodValid===false&&isVouVer(sources[state.sourceIndex])){
    const independent=sources.findIndex(s=>!isVouVer(s));
    if(independent>=0){state.sourceIndex=independent;renderSourceButtons(channel);}
    else{outageChannelId=channel.id;showLiveVodOutage();return;}
  }
  if (!sources.length) {
    if(outageChannelId===channel.id&&liveVodValid===false)showLiveVodOutage();
    else{placeholder.style.display='flex';message.textContent='Este canal não possui fontes cadastradas.';renderSourceButtons(channel);}
    return;
  }

  if(!sources[state.sourceIndex])state.sourceIndex=0;
  while(stage<3){
    while(state.sourceIndex<sources.length&&!liveSourceEligible(sources[state.sourceIndex],stage))state.sourceIndex++;
    if(state.sourceIndex<sources.length)break;
    stage++;state.sourceIndex=0;
  }
  if(stage===3){state.liveExhausted=true;state.retrying=false;placeholder.style.display='flex';message.textContent='Todas as fontes falharam.';return;}
  renderSourceButtons(channel);
  const source = sources[state.sourceIndex];
  state.activeLiveSource={channelId:channel.id,source:{...source}};
  const label = source.quality || `Servidor ${state.sourceIndex + 1}`;
  const proxiedUrl = buildStreamUrl(source,stage);
  const dvrKey=channel.id+":"+source.url;
  if(window.NacaumDVR?.key()!==dvrKey){window.NacaumDVR?.reset();state.dvrRetriedKey=null;}

  liveLoading(true);
  placeholder.style.display = "none";
  document.getElementById("liveVodOutage")?.remove();
  document.getElementById("externalFallback")?.remove();
  message.textContent = `${["Acesso direto","Proxy2","Proxy principal"][stage]}: ${label} (${state.sourceIndex + 1}/${(state.channels.find(c=>c.id===channel.id)?.sources||sources).length})…`;

  const tryNextSource = (reason) => {
    if (epoch!==state.playEpoch || state.retrying || state.selected !== channel.id) return;
    state.retrying = true;
    clearTimers();
    if(window.NacaumDVR?.key()===dvrKey && !/Codec|H.265/.test(reason) && state.dvrRetriedKey!==dvrKey){
      state.dvrRetriedKey=dvrKey;window.NacaumDVR.markStall();state.retrying=false;playCurrentSource(channel,stage);return;
    }

    const latest=state.channels.find(c=>c.id===channel.id)||channel;
    const idx=latest.sources.findIndex(s=>sameLiveSource(s,state.activeLiveSource?.source));
    let nextStage=stage, nextIndex=idx+1;
    const eligible=s=>liveSourceEligible(s,nextStage);
    while(nextStage<3){
      while(nextIndex<latest.sources.length&&!eligible(latest.sources[nextIndex]))nextIndex++;
      if(nextIndex<latest.sources.length)break;
      nextStage++;nextIndex=0;
    }
    if(nextStage<3){
      state.sourceIndex=nextIndex;state.retrying=false;
      renderSourceButtons(latest);
      playCurrentSource(latest,nextStage);
    } else {
      state.liveExhausted=true;
      state.retrying = false;
      // Uma falha normal de HLS/JW não é uma revogação do VOD.
      // A mensagem especial pertence ao fluxo de invalidação (revokeLiveVod).
      outageChannelId=null;
      stopLivePlayback();
      renderSourceButtons(latest);
      placeholder.style.display='flex';
      message.textContent=`Todas as fontes falharam (${reason}). Selecione outro servidor manualmente abaixo.`;
      showExternalFallback(latest,reason);
    }
  };

  state.videoCheckTimer=setTimeout(()=>tryNextSource("Tempo limite de conexão."),16000);
  const startVideoValidation = () => {
    clearTimers();
    const initialTime=video.currentTime;
    let lastPosition=initialTime,lastMovement=Date.now();
    state.videoCheckTimer=setTimeout(()=>{
      if(epoch!==state.playEpoch||state.selected!==channel.id||video.paused)return;
      if(video.readyState>=2&&(!video.videoWidth||!video.videoHeight))tryNextSource('Codec sem imagem.');
    },4500);
    state.videoWatchInterval=setInterval(()=>{
      if(epoch!==state.playEpoch||state.selected!==channel.id)return;
      if(video.paused){lastMovement=Date.now();return;}
      if(Number.isFinite(video.currentTime)&&Math.abs(video.currentTime-lastPosition)>.15){
       lastPosition=video.currentTime;lastMovement=Date.now();if(video.currentTime>30)state.dvrRetriedKey=null;return;
      }
      if(Date.now()-lastMovement>=18000)tryNextSource('Transmissão travada.');
    },4000);
  };

  if (isCrmLive(source)) {
    if (typeof window.jwplayer !== 'function') {
      tryNextSource('JW Player indisponível.');
      return;
    }
    const host = document.createElement('div');
    host.id = 'crmPlayerHost';
    host.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;';
    video.parentElement.append(host);
    video.style.display = 'none';
    document.body.classList.add('crm-player-active');
    const player = window.jwplayer(host.id);
    state.crmPlayer = player;
    try {
      player.setup({
        file: proxiedUrl, type: 'hls', width: '100%', height: '100%',
        autostart: true, mute: video.muted, volume: Math.round(video.volume * 100),
        primary: 'html5', stretching: 'uniform', preload: 'auto',
        hlsjsdefault: true, hlsjsConfig: { progressive: true, liveSyncDurationCount: 3, liveMaxLatencyDurationCount: 6, maxLiveSyncPlaybackRate: 1.05, backBufferLength: 30 }
      });
      let timer, pending, disposed = false, recovering = false;
      let lastPosition = null, lastMovement = performance.now();
      let lastReload = -Infinity, attempts = 0, stableSince = null;
      let pausedByUser = false, lastCatchup = -Infinity;
      const active = () => !disposed && epoch===state.playEpoch && state.selected===channel.id && state.crmPlayer === player;
      state.crmCleanup = () => {
        disposed = true;
        clearInterval(timer);
        clearTimeout(pending);
      };
      function reconnect(reason) {
        const now = performance.now();
        if (!active() || recovering || pausedByUser || now - lastReload < 12000) return;
        if (attempts >= 5) {
          stopCrmPlayer();
          tryNextSource('Falhas repetidas no JW Player.');
          return;
        }
        recovering = true;
        lastReload = now;
        attempts++;
        stableSince = null;
        message.textContent = 'Reconectando transmissão…';
        console.warn('[CRM JW] Reconexão:', reason, attempts);
        try { player.stop(); } catch {}
        pending = setTimeout(() => {
          if (!active()) return;
          try {
            player.load([{file: proxiedUrl, type: 'hls'}]);
            player.play();
          } catch (e) { console.warn('[CRM JW] Falha ao recarregar', e); }
          finally {
            recovering = false;
            lastPosition = null;
            lastMovement = performance.now();
          }
        }, 500);
      }
      player.on('play', () => {
        if (!active()) return;
        clearTimers();
        pausedByUser = false;
        lastMovement = performance.now();
        message.textContent = `Ao vivo • ${label}`;
      });
      player.on('pause', () => { if (active() && !recovering) pausedByUser = true; });
      player.on('error', () => tryNextSource('Erro de reprodução'));
      timer = setInterval(() => {
        if (!active() || recovering || pausedByUser) return;
        const now = performance.now();
        const media = document.querySelector('#crmPlayerHost video');
        const status = player.getState();
        if(status==='playing'&&media?.videoWidth>0&&media.readyState>=2)liveLoading(false);
        else if(status==='buffering')liveLoading(true);
        if (media && Number.isFinite(media.currentTime)) {
          const pos = media.currentTime;
          if (lastPosition === null || Math.abs(pos - lastPosition) > 0.1) {
            lastPosition = pos;
            lastMovement = now;
            if (status === 'playing') {
              stableSince ??= now;
              if (now - stableSince >= 30000) attempts = 0;
            }
          }
          // Only catch up inside a valid live seekable window with buffered media.
          if (status === 'playing' && !media.seeking && media.readyState >= 2 &&
              media.seekable.length && media.buffered.length && now - lastCatchup > 30000) {
            const i = media.seekable.length - 1;
            const edge = media.seekable.end(i);
            const target = edge - 15;
            if (Number.isFinite(edge) && edge - pos > 35 && target >= media.seekable.start(i)) {
              for (let j = 0; j < media.buffered.length; j++) {
                if (target >= media.buffered.start(j) && target + 2 <= media.buffered.end(j)) {
                  lastCatchup = now;
                  try { media.currentTime = target; } catch {}
                  break;
                }
              }
            }
          }
        }
        if (status !== 'playing') stableSince = null;
        if (['buffering', 'playing', 'idle', 'error'].includes(status) && now - lastMovement >= 10000) {
          reconnect('Reprodução sem avanço');
        }
      }, 1000);
      player.on('setupError', () => { if (state.crmPlayer === player) { stopCrmPlayer(); tryNextSource('Falha ao iniciar JW Player.'); } });
    } catch { stopCrmPlayer(); tryNextSource('Falha ao iniciar JW Player.'); }
    return;
  }

  video.onplaying=()=>{if(epoch===state.playEpoch)liveLoading(false);};
  video.ontimeupdate=()=>{if(epoch===state.playEpoch&&!video.paused&&video.readyState>=2&&video.videoWidth>0)liveLoading(false);};
  video.onwaiting=()=>{if(epoch===state.playEpoch&&!video.paused)liveLoading(true);};
  video.onpause=()=>{if(epoch===state.playEpoch)liveLoading(false);};
  if (window.Hls && Hls.isSupported()) {
    state.hls = new Hls({
      ...(window.NacaumDVR ? {fLoader:window.NacaumDVR.fragmentLoader()} : {}),
      enableWorker: true,
      lowLatencyMode: true,
      manifestLoadingTimeOut: 8000,
      fragLoadingTimeOut: 8000
    });

    state.hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
      if(epoch!==state.playEpoch)return;
      const levels = data.levels || [];
      if (levels.length > 0 && levels.every((l) => l.videoCodec && /^(hvc1|hev1)/i.test(l.videoCodec))) {
        tryNextSource("H.265 detectado.");
        return;
      }

      video.play().then(() => {
        message.textContent = `Ao vivo • ${label} (${state.sourceIndex + 1}/${(state.channels.find(c=>c.id===channel.id)?.sources||sources).length})`;
      }).catch(() => {
        message.textContent = `${label}: clique em play para iniciar.`;
      });
      startVideoValidation();
    });

    state.hls.on(Hls.Events.ERROR, (_event, data) => {
      if(epoch!==state.playEpoch)return;
      if (data.fatal) {
        tryNextSource("Erro no stream HLS.");
      }
    });

    window.NacaumDVR?.start(state.hls,dvrKey);
    state.hls.loadSource(proxiedUrl);
    state.hls.attachMedia(video);
  } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
    video.src = proxiedUrl;
    video.play().catch(() => {});
    startVideoValidation();
    video.onerror = () => {if(epoch===state.playEpoch)tryNextSource('Erro nativo.');};
  } else {
    liveLoading(false);
    message.textContent = "Navegador sem suporte a HLS.";
    placeholder.style.display = "flex";
  }
}

$("#channelSearch").addEventListener("input", renderChannels);

function updateClock() {
  $("#clock").textContent = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date());
}

$("#year").textContent = new Date().getFullYear();
updateClock();
setInterval(updateClock, 30000);
loadChannels();
function showExternalFallback(channel, reason) {
  const wrap = document.querySelector('.video-wrap');
  document.getElementById('externalFallback')?.remove();
  const source = (channel.sources || [])[state.sourceIndex];
  const url = source && !isVouVer(source) ? source.url : null;
  const box = document.createElement('div');
  box.id = 'externalFallback';
  box.className = 'external-fallback';
  const title = document.createElement('h2'); title.textContent = 'Não foi possível reproduzir este canal aqui';
  const info = document.createElement('p'); info.textContent = `Todas as fontes falharam (${reason}). Você pode tentar abrir a fonte diretamente em outra guia, caso o provedor permita.`;
  box.append(title, info);
  if (url && /^https?:\/\//i.test(url)) {
    const link = document.createElement('a'); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.className = 'external-open'; link.textContent = '↗ Abrir em outra página'; box.append(link);
  }
  wrap.append(box);
}

function updateProgramGuide(channel){
 const root=document.getElementById('programGuide');if(!root)return;
 const data=programGuideFor(channel);
 if(!data){root.textContent='Programação não disponível para este canal.';return}
 root.replaceChildren();
 const now=Date.now();
 const programs=Array.isArray(data.schedule)&&data.schedule.length?data.schedule:[data];
 const relevant=programs.filter(p=>p.end>now).slice(0,12);
 for(const item of relevant){
  const row=document.createElement('div');row.className='guide-row';
  if(item.start<=now&&item.end>now)row.classList.add('guide-now');
  const time=document.createElement('time');time.textContent=item.start&&item.end?`${new Date(item.start).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})} – ${new Date(item.end).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`:'AGORA';
  const label=document.createElement('strong');label.textContent=item.title||'Programa sem título';
  row.append(time,label);root.append(row);
 }
 if(!relevant.length)root.textContent='Sem próximos programas disponíveis.';
 const description=currentProgram(channel)?.description;if(description){const p=document.createElement('p');p.textContent=description;root.append(p)}
}

// A programação é independente da validade das credenciais e do índice dos canais.
function programGuideFor(channel){
 if(!channel)return undefined;
 const key=String(channel.name||'').replace(/\s*\((?:s\d+|ot|rk|b\d+|alt)\)\s*$/i,'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\b(hd|sd|fhd|uhd|4k|br|tv|channel)\b/g,'').replace(/[^a-z0-9]/g,'');
 return state.guide[channel.id]||state.guide['name:'+key];
}
function currentProgram(channel){const data=programGuideFor(channel),now=Date.now();return data?.schedule?.find(p=>p.start<=now&&p.end>now)||(data?.start<=now&&data?.end>now?data:undefined);}
function updateGuideUI(){
 renderChannels();
 const c=state.channels.find(x=>x.id===state.selected);
 if(c){const label=document.getElementById('playingCategory');if(label)label.textContent=currentProgram(c)?.title||'Programação indisponível';updateProgramGuide(c);}
 document.dispatchEvent(new Event('nacaum-guide-updated'));
}
let guideRequest=null;
async function refreshProgramGuide(){
 if(guideRequest)return guideRequest;
 guideRequest=(async()=>{try{const r=await fetch('/api/guide',{signal:AbortSignal.timeout(45000)});if(!r.ok)throw Error('HTTP '+r.status);const g=await r.json();if(!g||g.error||!Object.keys(g).length)return;state.guide=g;updateGuideUI();}catch(e){console.warn('[EPG]',e.message)}})();
 try{await guideRequest}finally{guideRequest=null;}
}
setInterval(updateGuideUI,60000);
setInterval(refreshProgramGuide,5*60000);

// Aviso discreto para streams esportivos com múltiplos canais numerados.
let sportsNoticeTimer = null;
function showSportsChannelNotice(channel) {
  const existing = document.getElementById('sports-channel-notice');
  if (existing) existing.remove();
  if (sportsNoticeTimer) clearTimeout(sportsNoticeTimer);
  const raw = String(channel?.name || '');
  const normalized = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let provider = '';
  let examples = '';
  if (/apple\s*tv/.test(normalized)) { provider = 'Apple TV'; examples = 'Apple TV 01 a 06'; }
  else if (/amazon|prime\s*video/.test(normalized)) { provider = 'Amazon Prime Video'; examples = 'Prime Video 01, 02 e outros disponíveis'; }
  else if (/disney\s*\+|disney\s*plus/.test(normalized)) { provider = 'Disney+'; examples = 'Disney+ 01 a 08'; }
  else if (/paramount/.test(normalized)) { provider = 'Paramount+'; examples = 'Paramount+ (Jogo 1, 2, 3...)'; }
  else if (/(?:^|[^a-z])(?:hbo\s*)?max(?:[^a-z]|$)/.test(normalized)) { provider = 'Max'; examples = 'Max 01, 02, 03, 04, 05, 06...'; }
  if (!provider) return;

  if (!document.getElementById('sports-channel-notice-style')) {
    const css = document.createElement('style');
    css.id = 'sports-channel-notice-style';
    css.textContent = `#sports-channel-notice{position:fixed;right:16px;bottom:88px;z-index:99999;max-width:min(380px,calc(100vw - 32px));display:flex;gap:12px;align-items:flex-start;padding:14px 14px 14px 16px;border:1px solid rgba(255,255,255,.18);border-left:3px solid #f59e0b;border-radius:12px;background:rgba(14,19,31,.94);color:#fff;box-shadow:0 12px 36px rgba(0,0,0,.38);font:14px/1.45 system-ui,-apple-system,sans-serif;backdrop-filter:blur(12px);animation:sportsNoticeIn .25s ease}#sports-channel-notice strong{display:block;font-size:14px;margin-bottom:4px}#sports-channel-notice p{margin:0;color:#d5d9e2;font-size:13px}#sports-channel-notice button{border:0;background:transparent;color:#cbd5e1;cursor:pointer;font-size:21px;line-height:1;padding:0 2px}#sports-channel-notice button:hover{color:white}@keyframes sportsNoticeIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}@media(max-width:600px){#sports-channel-notice{left:12px;right:12px;bottom:76px;max-width:none}}`;
    document.head.appendChild(css);
  }
  const box = document.createElement('aside');
  box.id = 'sports-channel-notice';
  box.setAttribute('role', 'status');
  box.setAttribute('aria-live', 'polite');
  const content = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = '⚠️ Aviso sobre ' + provider;
  const desc = document.createElement('p');
  desc.textContent = 'Se este canal não estiver passando o jogo, teste os outros canais da mesma plataforma (' + examples + '). O jogo pode estar em outra opção.';
  content.append(title, desc);
  const close = document.createElement('button');
  close.type = 'button'; close.textContent = '×'; close.setAttribute('aria-label', 'Fechar aviso');
  close.addEventListener('click', () => { box.remove(); clearTimeout(sportsNoticeTimer); });
  box.append(content, close);
  document.body.appendChild(box);
  sportsNoticeTimer = setTimeout(() => box.remove(), 11000);
}

// Estado do VOD atualizado a cada minuto, sem deixar fontes antigas ativas.
let liveRefreshBusy=false,liveLatestSources=null,liveVodValid=null,liveConfirmedAt=0,liveVersion=null;
let baseChannelIds=new Set(),outageChannelId=null;
const hiddenLiveChannel=c=>String(c?.name||'').trim().toLowerCase()==='globo'||c?.id==='globo-70';
const isVouVer=s=>String(s?.name||'').trim().toLowerCase()==='vouver'||isCrmLive(s);
const sameLiveSource=(a,b)=>!!a&&!!b&&(a.url===b.url||(isVouVer(a)&&isVouVer(b)&&vouverStreamId(a)&&vouverStreamId(a)===vouverStreamId(b)));
function vouverStreamId(s){if(!isVouVer(s)||!isCrmLive(s))return null;return new URL(s.url).pathname.match(/\/(\d+)\.m3u8$/)?.[1]||null}
function liveOutageNotice(text){
 let el=document.getElementById('liveVodNotice');
 if(!el){el=document.createElement('div');el.id='liveVodNotice';el.setAttribute('role','status');document.querySelector('.player-panel')?.append(el)}
 el.textContent=text;
 clearTimeout(liveOutageNotice.timer);
 liveOutageNotice.timer=setTimeout(()=>el.remove(),11000);
}
function stopLivePlayback(){
 window.NacaumDVR?.reset();
 liveLoading(false);
 state.playEpoch=(state.playEpoch||0)+1;
 state.activeLiveSource=null;state.retrying=false;
 clearTimers();stopCrmPlayer();
 if(state.hls){state.hls.destroy();state.hls=null;}
 const video=$('#video');video.pause();video.removeAttribute('src');video.load();
}
function showLiveVodOutage(){
 stopLivePlayback();
 $('#playerPlaceholder').style.display='none';
 document.getElementById('externalFallback')?.remove();
 document.getElementById('liveVodOutage')?.remove();
 const el=document.createElement('div');el.id='liveVodOutage';el.className='nacaum-vod-outage';el.setAttribute('role','status');
 el.innerHTML='<span class="nacaum-vod-outage-icon">⚠</span><strong>Transmissão temporariamente indisponível</strong><p>O Naçaum TV está passando por instabilidades neste canal.</p><small>Aguardando o restabelecimento do servidor…</small>';
 document.querySelector('.video-wrap').append(el);
 $('#playerMessage').textContent='Servidor VOD indisponível. Verificação automática a cada 60 segundos.';
 $('#sourceSelectorBar').style.display='none';
}
function revokeLiveVod(){
 ++additionalFetchGeneration;
 const selected=state.channels.find(c=>c.id===state.selected);
 const active=state.activeLiveSource?.channelId===state.selected?state.activeLiveSource.source:null;
 const affected=!!active&&isVouVer(active);
 // Stop the actual media session before changing any source indexes.
 if(affected){stopLivePlayback();liveOutageNotice('Instabilidade no servidor VOD. Buscando outro servidor deste canal…');}
 for(const c of state.channels)c.sources=(c.sources||[]).filter(s=>!isVouVer(s));
 state.channels=state.channels.filter(c=>!hiddenLiveChannel(c)&&c.sources.length>0);
 vodLoadedVersion=null;additionalComplete=false;priorityDone.clear();priorityPending.clear();
 const current=state.channels.find(c=>c.id===state.selected);
 if(affected){
  if(current?.sources.length){outageChannelId=null;state.sourceIndex=0;state.retrying=false;playCurrentSource(current);renderSourceButtons(current);}
  else{outageChannelId=state.selected;state.liveExhausted=true;showLiveVodOutage();}
 }else if(selected&&!current){outageChannelId=state.selected;state.liveExhausted=true;showLiveVodOutage();}
 else if(current){const chosen=current.sources.findIndex(s=>sameLiveSource(s,active));if(chosen>=0)state.sourceIndex=chosen;renderSourceButtons(current);}
 $('#channelCount').textContent=`${state.channels.length} canal(is)`;
 renderFilters();renderChannels();
 void loadAdditionalChannels({noVod:true});
}
function applyLiveRenewal(map){
 if(liveVodValid===false)return;
 const current=state.channels.find(c=>c.id===state.selected),active=state.activeLiveSource?.source;let restart=false;
 for(const c of state.channels)for(const s of c.sources||[]){const id=vouverStreamId(s),next=id&&map[id];if(next&&next!==s.url){if(sameLiveSource(s,active))restart=true;s.url=next}}
 if(restart&&current){const idx=current.sources.findIndex(s=>sameLiveSource(s,active));if(idx>=0){state.sourceIndex=idx;state.retrying=false;renderSourceButtons(current);playCurrentSource(current,isVouVer(current.sources[idx])?1:0)}}
}
let vodPageBusy=false,vodLoadedVersion=null;
async function loadVodPages(){
 if(vodPageBusy||liveVodValid!==true||vodLoadedVersion===liveVersion)return;
 vodPageBusy=true;const generation=liveVersion;let snapshot=null,part=0;
 try{
  const map=new Map(state.channels.map(c=>[c.id,c]));
  while(liveVodValid===true&&liveVersion===generation){
   const q=new URLSearchParams({part:String(part)});if(snapshot)q.set('version',snapshot);
   const r=await fetch('/api/channels-vod?'+q,{cache:'no-store',signal:AbortSignal.timeout(45000)});
   if(!r.ok)throw Error('HTTP '+r.status);
   const d=await r.json();if(liveVodValid!==true||liveVersion!==generation)return;
   if(d.valid!==true||d.pending)throw Error('VOD pendente');snapshot=d.version;
   for(const incoming of d.channels){if(hiddenLiveChannel(incoming))continue;let c=map.get(incoming.id);if(!c){c={...incoming,sources:[]};map.set(c.id,c);state.channels.push(c);}appendLiveSources(c,incoming.sources);}
   const current=map.get(state.selected);if(current){renderSourceButtons(current);if(state.liveExhausted&&current.sources.length){state.liveExhausted=false;state.sourceIndex=0;playCurrentSource(current);}}
   $('#channelCount').textContent=`${state.channels.length} canal(is)`;renderFilters();renderChannels();
   if(d.done){vodLoadedVersion=generation;additionalComplete=true;break;}part=d.next;await yieldUI();
  }
 }catch(e){console.warn('[VOD lotes]',e.message);setTimeout(()=>{if(liveVodValid===true)void loadVodPages()},15000)}finally{vodPageBusy=false;}
}
async function refreshLiveCredentials(){
 if(liveRefreshBusy)return;
 liveRefreshBusy=true;
 try{
  const r=await fetch('/api/stream-generation?kind=vod',{cache:'no-store'});
  if(!r.ok)throw Error('Status indisponível');
  const d=await r.json();
  if(d.valid!==true&&d.valid!==false)throw Error('Status indefinido');
  if(d.valid===false){
   if(liveVodValid!==false){liveVodValid=false;liveLatestSources=null;revokeLiveVod();}
   return;
  }
  const previous=liveVodValid;
  const changed=liveVersion!==d.version;
  liveVodValid=true;liveConfirmedAt=Number(d.confirmedAt)||Date.now();liveVersion=d.version;
  if(previous===false){
   liveOutageNotice('Servidor VOD restabelecido. Atualizando os canais disponíveis.');
   void loadVodPages();
  }else{
   void loadVodPages();
  }
 }catch(e){
  if(liveVodValid!==false&&Date.now()-liveConfirmedAt>=600000){liveVodValid=false;liveLatestSources=null;revokeLiveVod();}
 }finally{liveRefreshBusy=false;}
}
setInterval(refreshLiveCredentials,60000);
// Atualizações da lista do Saimo nunca dependem da saúde do VOD.
setInterval(()=>{if(!document.hidden&&!vodPageBusy)void loadAdditionalChannels({noVod:true})},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshLiveCredentials()});
