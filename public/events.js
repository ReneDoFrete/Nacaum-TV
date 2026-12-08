
// Interface da página de eventos da Naçaum TV.
const $=s=>document.querySelector(s),safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let all=[],selected='Todos',featured=null;
const TZ='America/Sao_Paulo';
const fmt=iso=>new Intl.DateTimeFormat('pt-BR',{timeZone:TZ,hour:'2-digit',minute:'2-digit'}).format(new Date(iso));
const slug=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const label=e=>e.status==='live'?`● AO VIVO${e.minute?' · '+e.minute:''}`:e.status==='finished'?'ENCERRADO':fmt(e.utcTime);
const score=e=>e.score||'×';
const logoUrl=(e,side)=>{
  const id=e[side+'TeamId'],direct=e[side+'Logo'];
  if(typeof direct==='string'&&/^https:\/\/images\.fotmob\.com\/image_resources\/logo\/teamlogo\/\d+\.png$/.test(direct))return direct;
  if(Number.isSafeInteger(Number(id))&&Number(id)>0)return `https://images.fotmob.com/image_resources/logo/teamlogo/${Number(id)}.png`;
  return null;
};
const emblem=(e,side)=>{
  const name=side==='home'?e.home:e.away,src=logoUrl(e,side);
  return `<span class="team-emblem ${src?'has-logo':''}">${src?`<img src="${safe(src)}" alt="Escudo de ${safe(name)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="emblem-fallback" hidden>${safe(name.slice(0,2).toUpperCase())}</span>`:safe(name.slice(0,2).toUpperCase())}</span>`;
};

// Nomes bonitos e slugs da página /live.
const prettyNames={
  'xsports':'X Sports','x sports':'X Sports',
  'nsports':'N Sports','n sports':'N Sports',
  'record':'Record TV','record tv':'Record TV',
  'band':'Band','band tv':'Band',
  'sportynet':'SportyNet','sporty net':'SportyNet',
  'bandsports':'BandSports','band sports':'BandSports',
  'redetv':'RedeTV!','rede tv':'RedeTV!',
  'ge tv':'GE TV','getv':'GE TV',
  'cazetv':'CazéTV','caze tv':'CazéTV',
  'sportv':'SporTV','premiere':'Premiere','apple tv':'Apple TV'
};

const channelKey=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const prettyChannel=s=>prettyNames[channelKey(s)]||s;

const channelSlugs={
  'xsports':'x-sports','x sports':'x-sports',
  'nsports':'n-sports','n sports':'n-sports',
  'record':'record-tv','record tv':'record-tv',
  'sportynet':'sportynet','sporty net':'sportynet',
  'band':'band','band tv':'band',
  'bandsports':'bandsports','band sports':'bandsports',
  'apple tv':'apple-tv-01',
  'redetv':'redetv','rede tv':'redetv'
};

const channelSlug=name=>channelSlugs[channelKey(name)]||slug(name);

const channels=e=>(e.channels||[]).map(c=>`<a href="/live#${encodeURIComponent(channelSlug(c))}" class="event-channel">▶ ${safe(prettyChannel(c))}</a>`).join('');

// Setas acompanham a rolagem real.
function updateRailArrows(){
  for(const [railId,prevId,nextId] of [['eventsRail','eventsPrev','eventsNext'],['eventsGrid','todayPrev','todayNext']]){
    const rail=$('#'+railId),prev=$('#'+prevId),next=$('#'+nextId);
    if(!rail||!prev||!next)continue;
    const maxScroll=Math.max(0,rail.scrollWidth-rail.clientWidth),canScroll=maxScroll>2;
    prev.hidden=!canScroll||rail.scrollLeft<=2;
    next.hidden=!canScroll||rail.scrollLeft>=maxScroll-2;
  }
}

let arrowsFrame=0;
function scheduleRailArrows(){
  if(arrowsFrame)return;
  arrowsFrame=requestAnimationFrame(()=>{
    arrowsFrame=0;
    updateRailArrows();
  });
}

const selectedList=()=>all.filter(e=>selected==='Todos'||(selected==='Ao vivo'&&e.status==='live')||(selected==='Encerrados'&&e.status==='finished')||(selected==='Agendados'&&e.status==='scheduled')).sort((a,b)=>Date.parse(a.utcTime)-Date.parse(b.utcTime));

function showHero(e){
  featured=e;

  if(!e){
    $('#heroTitle').textContent='Os jogos de hoje, em um só lugar.';
    $('#heroSubtitle').textContent='Acompanhe os horários, placares e canais de transmissão.';
    $('#heroMeta').textContent='Programação do dia';
    $('#heroChannels').innerHTML='';
    $('#heroArt').innerHTML='';
    return;
  }

  $('#heroTitle').textContent=`${e.home} × ${e.away}`;
  $('#heroSubtitle').textContent=e.status==='live'?(e.score||'Partida em andamento'):e.status==='finished'?(e.score||'Partida encerrada'):'Começa em breve';

  $('#heroMeta').innerHTML=`${safe(e.league)} &nbsp; • &nbsp; <span class="hero-status ${e.status==='live'?'is-live':''}">${safe(label(e))}</span>`;

  $('#heroChannels').innerHTML=channels(e);

  const home=logoUrl(e,'home'),away=logoUrl(e,'away');

  $('#heroArt').innerHTML=[['home',home,e.home],['away',away,e.away]]
    .map(([side,url,name])=>url?`<img class="hero-crest hero-crest-${side}" src="${safe(url)}" alt="" aria-hidden="true" referrerpolicy="no-referrer" onerror="this.style.display='none'">`:'')
    .join('');
}

function card(e,compact=false){
  return `<article class="event-card ${featured?.id===e.id?'featured':''}" tabindex="0" data-id="${safe(e.id)}">
    <div class="card-head">
      <span class="card-league">${safe(e.league)}</span>
      <span class="card-time ${safe(e.status)}">${safe(label(e))}</span>
    </div>
    <div class="card-match">
      <div class="team">
        ${emblem(e,'home')}
        <span>${safe(e.home)}</span>
      </div>
      <strong class="versus">${safe(score(e))}</strong>
      <div class="team">
        ${emblem(e,'away')}
        <span>${safe(e.away)}</span>
      </div>
    </div>
    <div class="card-footer">
      ${(e.channels||[]).length
        ? `<span>${safe(e.channels.map(prettyChannel).join(' • '))}</span>`
        : '<span>Sem canal identificado</span>'}
    </div>
    <div class="card-links">${channels(e)}</div>
  </article>`;
}

function render(){
  const types=['Todos','Ao vivo','Agendados','Encerrados'];

  $('#eventFilters').innerHTML=types.map(t=>`<button class="events-filter ${t===selected?'active':''}" data-type="${t}">${t} <span>${t==='Todos'?all.length:all.filter(e=>t==='Ao vivo'?e.status==='live':t==='Encerrados'?e.status==='finished':e.status==='scheduled').length}</span></button>`).join('');

  $('#eventFilters').querySelectorAll('button').forEach(b=>b.onclick=()=>{
    selected=b.dataset.type;
    render();
  });

  const live=all.filter(e=>e.status==='live')
    .sort((a,b)=>Date.parse(a.utcTime)-Date.parse(b.utcTime));

  const list=selectedList();

  $('#eventsCount').textContent=`${list.length} partida${list.length===1?'':'s'}`;
  $('#gridTitle').textContent='Eventos de hoje';

  $('#eventsRail').innerHTML=live.length
    ? live.map(e=>card(e,true)).join('')
    : '<div class="events-empty">Nenhuma partida ao vivo no momento.</div>';

  $('#eventsGrid').innerHTML=list.length
    ? list.map(e=>card(e)).join('')
    : '<div class="events-empty">Nenhuma partida nessa categoria.</div>';

  scheduleRailArrows();

  document.querySelectorAll('.event-card').forEach(el=>{
    const select=()=>{
      const e=all.find(x=>String(x.id)===el.dataset.id);
      if(e){
        showHero(e);
        document.querySelectorAll('.event-card').forEach(c=>
          c.classList.toggle('featured',c.dataset.id===el.dataset.id)
        );
      }
    };

    el.addEventListener('pointerenter',select);
    el.addEventListener('click',ev=>{
      if(!ev.target.closest('a'))select();
    });
    el.addEventListener('focus',select);
    el.addEventListener('keydown',ev=>{
      if(ev.key==='Enter')select();
    });
  });
}

let refreshing=false;
let loadedEvents=false;
async function refresh(){
  if(refreshing)return;
  refreshing=true;
  try{
    const r=await fetch('/api/events',{cache:'no-store'});
    const d=await r.json();

    if(!r.ok)throw Error(d.detail||d.error||'Erro na API');

    if(d.pending){if(!loadedEvents)$('#eventsGrid').innerHTML='<div class="events-empty">Aguardando a atualização automática dos eventos.</div>';return;}
    all=(d.events||[]).filter(e=>
      new Intl.DateTimeFormat('en-CA',{
        timeZone:TZ,
        year:'numeric',
        month:'2-digit',
        day:'2-digit'
      }).format(new Date(e.utcTime))===d.date
    );

    $('#eventsDate').textContent=new Date().toLocaleDateString('pt-BR',{
      timeZone:TZ,
      dateStyle:'full'
    });

    const firstEligible=[...all]
      .filter(e=>e.status==='live'||e.status==='scheduled')
      .sort((a,b)=>Date.parse(a.utcTime)-Date.parse(b.utcTime))[0]||null;

    showHero(firstEligible);
    render();
    loadedEvents=true;

  }catch(e){
    if(loadedEvents)return;
    $('#eventsGrid').innerHTML=`<div class="events-empty events-error">${safe(e.message)}</div>`;
    $('#eventsRail').innerHTML='';
  }finally{refreshing=false;}
}

for(const id of ['eventsRail','eventsGrid']){
  $('#'+id).addEventListener('scroll',scheduleRailArrows,{passive:true});
}

window.addEventListener('resize',scheduleRailArrows);

if(typeof ResizeObserver!=='undefined'){
  const railResizeObserver=new ResizeObserver(scheduleRailArrows);
  for(const id of ['eventsRail','eventsGrid']){
    railResizeObserver.observe($('#'+id));
  }
}

$('#eventsPrev').onclick=()=>$('#eventsRail').scrollBy({left:-350,behavior:'smooth'});
$('#eventsNext').onclick=()=>$('#eventsRail').scrollBy({left:350,behavior:'smooth'});
$('#todayPrev').onclick=()=>$('#eventsGrid').scrollBy({left:-350,behavior:'smooth'});
$('#todayNext').onclick=()=>$('#eventsGrid').scrollBy({left:350,behavior:'smooth'});

scheduleRailArrows();
refresh();
setInterval(refresh,60000);
