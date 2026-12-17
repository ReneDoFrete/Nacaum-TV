import {readIndex,lookup,names,sources} from '../../lib/vod-identities.js';
import {extra} from './vod-extra.js';
const ORIGIN='https://filmes-saimo.pages.dev';
const TMDB='https://api.themoviedb.org/3';
const json=(value,status=200,ttl=300)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':`public, max-age=${ttl}`}});
const clean=s=>String(s||'').trim();
const safeId=s=>/^[0-9]+$/.test(String(s||''))?String(s):null;
const normalize=s=>clean(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const isUrl=s=>/^https?:\/\//i.test(s);
// Converte identificadores compactos do catálogo em URLs reproduzíveis.
function expandSources(raw,kind){
 const base=kind==='series'?'https://nixplay.lat/series/saimo-vods/221097/':'https://nixplay.lat/movie/saimo-vods/221097/';
 const direct=[],compact=[];
 for(const item of String(raw||'').split(',')){
  const part=item.trim().replace(/\\:/g,':');
  if(!part)continue;
  if(/^https?:\/\//i.test(part)){
   direct.push(part);
   continue;
  }
  const prefix=kind==='series'?'19:':'18:';
  if(!part.startsWith(prefix))continue;
  const path=part.slice(prefix.length).trim();
  // Preserva extensão, query string e identificadores sem extensão.
  // Impede caminhos externos e espaços sem restringir formatos de mídia.
  if(!path||/[\s\\#]/.test(path)||path.startsWith('/')||path.includes('..')||/^[a-z]+:\/\//i.test(path))continue;
  compact.push(base+path);
 }
 // Fontes diretas são prioritárias; mantém o fallback de proxy do player.
 return [...new Set([...direct,...compact])];
}

function movieLine(line,i){
 const [title,...fields]=line.split('\t');if(!clean(title)||title.startsWith('#'))return null;
 const sources={dub:[],leg:[]};for(const f of fields){const m=f.match(/^(dub|leg)=(.*)$/i);if(m)sources[m[1].toLowerCase()].push(...expandSources(m[2],'movie'));}
 const match=fields.join(' ').match(/[?&]id=(\d+)/);return {key:`movie-${i}`,title:clean(title),tmdbId:match?Number(match[1]):null,type:'movie',hasDub:!!sources.dub.length,hasLeg:!!sources.leg.length,sources};
}
function seriesLine(line,i){
 const [title,year,...extra]=line.split('\t');if(!clean(title)||title.startsWith('#'))return null;
 const match=line.match(/[?&]id=(\d+)/);return {key:`tv-${i}`,title:clean(title),year:/^\d{4}$/.test(year)?year:'',tmdbId:match?Number(match[1]):null,type:'tv',hasDub:false,hasLeg:false,sources:{dub:[],leg:[]}};
}
function episodeRows(raw){
 let current=null;const groups=[];
 for(const line of raw.split(/\r?\n/)){
  if(line.startsWith('@')){const fields=line.slice(1).split('\t');current={title:clean(fields[0]),year:clean(fields[1]),tmdbId:clean(fields[2]),episodes:[]};groups.push(current);continue;}
  if(!current)continue;
  const f=line.split('\t');if(f.length<4)continue;
  const season=Number(f[0]),episode=Number(f[1]),lang=clean(f[2]).toLowerCase(),url=clean(f.slice(3).join('\t'));
  if(!Number.isInteger(season)||!Number.isInteger(episode)||!['dub','leg'].includes(lang)||!url)continue;
  let ep=current.episodes.find(x=>x.season===season&&x.episode===episode);
  if(!ep){ep={season,episode,sources:{dub:[],leg:[]}};current.episodes.push(ep)}ep.sources[lang].push(...expandSources(url,'series'));
 }
 return groups;
}
function supplemental(raw,category){
 const result=[];let n=0;
 for(const line of raw.split(/\r?\n/)){
  if(!line.trim()||line.startsWith('#'))continue;
  const f=line.split('\t');let title=clean(f[0]).replace(/^@/,'');if(!title)continue;
  const urls=(line.match(/https?:\/\/[^\s,]+/g)||[]);
  const m=line.match(/[?&]id=(\d+)/);
  if(!urls.length&&!/^[^\t]+\t/.test(line))continue;
  result.push({key:`${category}-${n++}`,title,tmdbId:m?Number(m[1]):null,type:'tv',hasDub:false,hasLeg:false,sources:{dub:[],leg:[]}});
 }
 return result;
}
// Arquivos especializados: cada cabeçalho @ representa um título (não um episódio).
const specializedCache=new Map();
async function specializedCatalog(category){
 const cached=specializedCache.get(category);
 if(cached&&Date.now()-cached.at<15*60*1000)return cached.items;
 const raw=await fetchTxt(`redeflix/links-${category==='anime'?'animes':'doramas'}.txt?v=29908719`);
 const items=[];let current=null;
 for(const line of raw.split(/\r?\n/)){
  if(!line.startsWith('@'))continue;
  const fields=line.slice(1).split('\t');const title=clean(fields[0]);if(!title)continue;
  const year=/^(?:19|20)\d{2}$/.test(clean(fields[1]))?clean(fields[1]):'';
  const tmdbId=safeId(clean(fields[2]));
  current={key:`${category}-${items.length}`,title,year,tmdbId:tmdbId?Number(tmdbId):null,type:'tv',category,hasDub:false,hasLeg:false,sources:{dub:[],leg:[]}};
  items.push(current);
 }
 specializedCache.set(category,{at:Date.now(),items});return items;
}
function findSpecializedEpisodes(raw,title,year,id){
 const groups=episodeRows(raw);const target=normalize(title);const dated=year?normalize(`${title} ${year}`):null;
 // Prefere identificação TMDB, depois título exato e por fim título + ano.
 const idMatch=id?groups.find(g=>g.tmdbId===String(id)):null;
 return idMatch||groups.find(g=>normalize(g.title)===target)||groups.find(g=>dated&&normalize(g.title)===dated)||null;
}
const fetchTxt=async(path)=>{const r=await fetch(`${ORIGIN}/${path}`,{cf:{cacheTtl:1200,cacheEverything:true}});if(!r.ok)throw new Error(`${path}: HTTP ${r.status}`);const raw=await r.text();if(/^\s*</.test(raw))throw new Error(`${path}: HTML inesperado`);return raw};
const paths={anime:'redeflix/links-animes.txt',series:'redeflix/links-series.txt',dorama:'redeflix/links-doramas.txt'};
// Categorias do Saimo: incluem filmes e séries, sem remover títulos de suas seções originais.
const categoryCache=new Map();
async function categoryRows(env){
 const cached=categoryCache.get('rows');if(cached&&Date.now()-cached.at<20*60*1000)return cached.rows;
 let rows=[];
 try{const raw=await fetchTxt('categorias.txt');for(const line of raw.split(/\r?\n/)){const f=line.split('\t');if(!['f','s'].includes(f[0])||f.length<3)continue;const tags=f[2].split(',').map(x=>x.trim().toLowerCase()).filter(x=>['anime','dorama','kids','novela'].includes(x));if(tags.length)rows.push({kind:f[0],title:f[1].trim(),tags});}}catch(error){console.warn('[Categorias remotas]',error)}
 if(!rows.length&&env.ASSETS){const r=await env.ASSETS.fetch('https://local.invalid/vod-category-snapshot.json');if(r.ok){const d=await r.json();rows=d.categories.map(([kind,title,tags])=>({kind,title,tags}));}}
 if(!rows.length)throw Error('Lista de categorias indisponível');categoryCache.set('rows',{at:Date.now(),rows});return rows;
}
async function classifiedItems(env,category){const rows=(await categoryRows(env)).filter(r=>r.tags.includes(category));return rows.map((r,n)=>({key:`${category}-${n}`,title:r.title,type:r.kind==='f'?'movie':'tv',category,sourceCategory:r.kind==='f'?'movie':'series',sources:{dub:[],leg:[]},hasDub:false,hasLeg:false}));}
export async function onRequestGet({request,env={}}){
 const u=new URL(request.url),p=u.searchParams;const key=env.TMDB_API_KEY,token=env.TMDB_READ_TOKEN;
 try{
  if(p.get('counts')==='1'){const rows=await categoryRows(env);const counts={anime:0,dorama:0,kids:0,novela:0,movie:0,series:0};for(const row of rows)for(const tag of row.tags)counts[tag]++;try{const raw=await fetchTxt('busca.txt');for(const line of raw.split(/\r?\n/)){const f=line.split('\t');if(f[1]==='f')counts.movie++;else if(f[1]==='s')counts.series++;}}catch(e){console.warn('[Contagens busca]',e);if(env.ASSETS){const r=await env.ASSETS.fetch('https://local.invalid/vod-category-snapshot.json');if(r.ok){const data=await r.json();counts.movie=data.counts.movie;counts.series=data.counts.series;}}}return json({counts},200,1200);}
  if(p.has('letter')||p.has('category')||p.has('episodes')){
   const letter=clean(p.get('letter')||'A').toUpperCase();const category=clean(p.get('category')||'movie').toLowerCase();
   if(!/^(?:[A-Z]|#)$/.test(letter))return json({error:'Letra inválida'},400);
   if(!['movie','series','anime','dorama','kids','novela'].includes(category))return json({error:'Categoria inválida'},400);
   if(p.has('episodes')){
    const title=clean(p.get('episodes')), id=safeId(p.get('tmdbId')), year=clean(p.get('year'));
    if(!title)return json({error:'Informe o título'},400);
    const items=await readIndex(env,request).catch(()=>[]);
    const find=lookup(items), identity=find('tv',title,id), targetId=id||safeId(identity?.tmdbId);
    const aliases=[...new Set([title,...(identity?names(identity):[])])];
    const accepted=new Set(aliases.map(normalize));
    const matches=g=>{
      const gid=safeId(g.tmdbId);
      if(targetId&&gid)return targetId===gid;
      const resolved=find('tv',g.title,gid);
      if(targetId&&resolved?.tmdbId&&String(resolved.tmdbId)!==targetId)return false;
      if(!accepted.has(normalize(g.title))&&!accepted.has(normalize(`${g.title} (${g.year})`)))return false;
      return !year||!g.year||year===g.year||!!(targetId&&resolved?.tmdbId&&String(resolved.tmdbId)===targetId);
    };
    const buckets=[...new Set(aliases.map(t=>{const c=normalize(t)[0]?.toUpperCase();return /^[A-Z]$/.test(c)?c:'%23'}))];
    const groups=[];
    await Promise.all(buckets.map(async bucket=>{
      let pages=[];
      try{const raw=await fetchTxt(`series-${bucket}.txt`);for(const line of raw.split(/\r?\n/)){const [t,y,page]=line.split('\t');if(matches({title:t,year:y})&&/^\d+$/.test(page||''))pages.push(Number(page));}}catch{}
      if(!pages.length)pages=Array.from({length:12},(_,n)=>n);
      for(const page of new Set(pages)){try{groups.push(...episodeRows(await fetchTxt(`series-${bucket}-${page}.txt`)).filter(matches));}catch{}}
    }));
    const tags=new Set([category,...(identity?.categories||[]),identity?.category]);
    await Promise.all(['anime','dorama'].filter(c=>tags.has(c)).map(async c=>{try{groups.push(...episodeRows(await fetchTxt(`redeflix/links-${c==='anime'?'animes':'doramas'}.txt?v=29908719`)).filter(matches));}catch{}}));
    const added=await extra(env,'/sources',new URLSearchParams({kind:'tv',title:identity?.title||title,id:targetId||''}).toString());
    if(added?.episodes)groups.push(added);
    const merged=new Map();
    for(const group of groups)for(const ep of group.episodes||[]){const k=`${ep.season}:${ep.episode}`;merged.set(k,{...ep,sources:sources(merged.get(k)?.sources,ep.sources)});}
    const episodes=[...merged.values()].sort((a,b)=>a.season-b.season||a.episode-b.episode);
    return json({title,matchedTitle:identity?.title||groups[0]?.title||null,episodes,found:!!episodes.length},200,60);
   }
   if(['anime','dorama','kids','novela'].includes(category)){
    const items=await classifiedItems(env,category).catch(()=>[]);const more=await extra(env,'/catalog')||[];const seen=new Set(items.map(x=>normalize(x.title)));for(const x of more.filter(x=>x.category===category)){if(!seen.has(normalize(x.title))){items.push({...x,type:'tv',sourceCategory:'series',sources:{dub:[],leg:[]}});seen.add(normalize(x.title))}}
    return json({category,count:items.length,items},200,900);
   }
   let raw,items=[];
   if(category==='movie'){
    raw=await fetchTxt(`filmes-${letter==='#'?'%23':letter}.txt`);
    items=raw.split(/\r?\n/).map(movieLine).filter(Boolean);
    if(letter==='V')items.unshift({key:'movie-tmdb-1003596',title:'Vingadores: Doomsday',tmdbId:1003596,type:'movie',year:'2026',poster_path:'/cWXtJhrlruF8CeYuaBGE8vdj3Q9.jpg',genres:['Ficção científica','Ação','Aventura'],aliases:['Avengers: Doomsday'],hasDub:true,hasLeg:true,sources:{dub:['https://edge1-madrid-sprintcdn.r66nv9ed.com/hls2/05/12719/fs7wtwrrkzdy_x/master.m3u8?t=fjvA0r9F2CJf9W1FF7F9e2YKCuo9FoqCMFgNtQF_X6Y&s=1797467276&e=10800&f=63595052&srv=1075&asn=&sp=5500&p=0', 'https://specified-farming-incorporated-limits.trycloudflare.com/filmes/filmedub.mp4'],leg:['https://specified-farming-incorporated-limits.trycloudflare.com/filmes/filme.mp4']}});
   }
   else if(category==='series'){
    raw=await fetchTxt(`series-${letter==='#'?'A':letter}.txt`);items=raw.split(/\r?\n/).map(seriesLine).filter(Boolean);
   }else{
    raw=await fetchTxt(paths[category]);items=supplemental(raw,category);
    // Fallback to the general series index if the specialized list cannot be parsed.
   }
   const more=await extra(env,'/catalog')||[];const seen=new Set(items.map(x=>normalize(x.title)));for(const x of more.filter(x=>x.category===category&&x.letter===letter)){if(!seen.has(normalize(x.title))){items.push({...x,type:category==='movie'?'movie':'tv',sources:{dub:[],leg:[]}});seen.add(normalize(x.title))}}return json({category,letter,count:items.length,items},200,60);
  }
  if(!key&&!token)return json({error:'Configure TMDB_API_KEY ou TMDB_READ_TOKEN'},503);
  const type=p.get('type')==='tv'?'tv':'movie';let endpoint;
  if(p.has('id')){const id=safeId(p.get('id'));if(!id)return json({error:'ID inválido'},400);endpoint=`/${type}/${id}?language=pt-BR&append_to_response=credits,${type==='tv'?'content_ratings':'release_dates'}`}
  else if(p.has('search')){const q=clean(p.get('search')).slice(0,100);endpoint=`/search/${type}?language=pt-BR&query=${encodeURIComponent(q)}`}
  else if(p.has('season')){const id=safeId(p.get('tvId')),season=safeId(p.get('season'));if(!id||!season)return json({error:'Temporada inválida'},400);endpoint=`/tv/${id}/season/${season}?language=pt-BR`}
  else return json({error:'Use category, letter, episodes, id, search ou season'},400);
  const url=`${TMDB}${endpoint}${key?`&api_key=${encodeURIComponent(key)}`:''}`;
  const r=await fetch(url,{headers:token?{Authorization:`Bearer ${token}`}:{},cf:{cacheTtl:86400,cacheEverything:true}});
  if(!r.ok)return json({error:'Erro TMDB',status:r.status},r.status);
  return json(await r.json(),200,86400);
 }catch(e){return json({error:e.message||'Erro ao consultar catálogo'},502)}
}
