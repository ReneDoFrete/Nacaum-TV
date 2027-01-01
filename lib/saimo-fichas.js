import {fetchSaimo} from './saimo-cofre.js';
const TTL=7200000;
let cached, pending, retry=0;
const norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function withoutSuffix(title){
 let value=String(title||'').trim(), previous;
 do { previous=value; value=value.replace(/\s*\((?!\s*\d{4}\s*\))[^()]*\)\s*$/u,'').trim(); } while(value!==previous);
 return value;
}
export function parseFichas(raw){
 const exact=new Map(), ids=new Map();
 for(const line of raw.split(/\r?\n/)){
  const [t,title,id,poster,genres]=line.split('\t');
  if(!['f','s'].includes(t)||!title||!/^\d+$/.test(id||'')||!Number(id))continue;
  const type=t==='f'?'movie':'tv', k=type+':'+id, n=type+':'+norm(title);
  let row=ids.get(k);
  if(!row){row={type,title,tmdbId:Number(id),aliases:[],poster_path:poster||'',genres:(genres||'').split(',').filter(Boolean)};ids.set(k,row);}
  row.aliases.push(title); if(!row.poster_path)row.poster_path=poster||'';
  if(!exact.has(n))exact.set(n,row);else if(exact.get(n)!==row)exact.set(n,null);
 }
 return {exact,ids};
}
export async function loadFichas(env){
 if(cached&&Date.now()-cached.at<TTL)return cached.data;
 if(pending)return pending;
 if(Date.now()<retry)return cached?.data||parseFichas('');
 pending=(async()=>{try{
  const r=await fetchSaimo('filmes','fichas.txt',env,{signal:AbortSignal.timeout(20000),cf:{cacheTtl:7200,cacheEverything:true}});
  const data=parseFichas(await r.text());if(!data.ids.size)throw Error('Fichas vazias');
  cached={at:Date.now(),data};return data;
 }catch(e){retry=Date.now()+60000;console.warn('[Fichas]',e.message);return cached?.data||parseFichas('');}})();
 try{return await pending;}finally{pending=null;}
}
// Usa somente correspondências exatas e não ambíguas; IDs existentes têm prioridade.
export function identify(row,type,fichas){
 let match=row.tmdbId?fichas.ids.get(type+':'+row.tmdbId):fichas.exact.get(type+':'+norm(row.title));
 if(!match&&!row.tmdbId){
  const clean=withoutSuffix(row.title);
  if(clean&&clean!==row.title)match=fichas.exact.get(type+':'+norm(clean));
 }
 if(!match)return row;
 return {...row,tmdbId:row.tmdbId||match.tmdbId,poster_path:row.poster_path||match.poster_path,genres:row.genres?.length?row.genres:match.genres,aliases:[...new Set([...(row.aliases||[]),...match.aliases])]};
}
export function mergeIdentified(rows,type,fichas){
 const out=new Map();for(const original of rows){const r=identify(original,type,fichas), k=r.tmdbId?'id:'+r.tmdbId:'title:'+norm(r.title), old=out.get(k);
 if(!old){out.set(k,r);continue;}
 const sources=Object.fromEntries(['dub','leg'].map(l=>[l,[...new Set([...(old.sources?.[l]||[]),...(r.sources?.[l]||[])])]]));
 out.set(k,{...r,...old,aliases:[...new Set([old.title,r.title,...(old.aliases||[]),...(r.aliases||[])])],sources,hasDub:!!sources.dub.length||old.hasDub||r.hasDub,hasLeg:!!sources.leg.length||old.hasLeg||r.hasLeg});
 }return [...out.values()];
}
