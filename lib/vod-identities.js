import {vodAvailable} from '../functions/api/vod-extra.js';
import {identify} from './saimo-fichas.js';
import {mergeCatalog} from './vod-merge.js';
export const norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const kind=x=>x.type==='movie'?'movie':'tv';
export const names=x=>[...new Set([x.title,...(x.aliases||[])].filter(Boolean))];
export const sources=(...rows)=>Object.fromEntries(['dub','leg'].map(k=>[k,[...new Set(rows.flatMap(x=>x?.[k]||[]))]]));
export function lookup(items){const ids=new Map(),titles=new Map();for(const x of items){if(x.tmdbId)ids.set(kind(x)+':'+x.tmdbId,x);for(const n of names(x)){const k=kind(x)+':'+norm(n);if(!titles.has(k))titles.set(k,x);else if(titles.get(k)!==x)titles.set(k,null)}}return (type,title,id)=>ids.get(type+':'+id)||titles.get(type+':'+norm(title))||null;}
export function groupRows(rows,items,fichas){const find=lookup(items),out=new Map();for(const raw of rows){const r=fichas?identify(raw,'movie',fichas):raw;const x=find('movie',r.title,r.tmdbId);const id=r.tmdbId||x?.tmdbId||null;const key=id?'id:'+id:'title:'+norm(x?.title||r.title);const old=out.get(key);out.set(key,{title:old?.title||x?.title||r.title,tmdbId:id,aliases:[...new Set([...(old?.aliases||[]),r.title,...(r.aliases||[]),...(x?names(x):[])])],...sources(old,r)});}// Segunda passagem: somente entradas sem ID e com sufixo textual.
 const index=new Map();
 const clean=t=>String(t||'').replace(/\s*\((?!\s*\d{4}\s*\))[^()]*\)\s*$/g,'').trim();
 const base=t=>norm(clean(t).replace(/\s*\(\d{4}\)\s*$/,''));
 for(const row of out.values())if(row.tmdbId)for(const n of names(row)){
  const k=base(n);if(!k)continue;
  if(!index.has(k))index.set(k,row);else if(index.get(k)!==row)index.set(k,null);
 }
 for(const [key,row] of out){
  if(row.tmdbId)continue;
  const title=clean(row.title);if(title===row.title.trim())continue;
  const target=index.get(base(title));if(!target)continue;
  const year=title.match(/\((\d{4})\)\s*$/)?.[1];
  if(year&&!names(target).some(n=>n.match(/\((\d{4})\)\s*$/)?.[1]===year))continue;
  Object.assign(target,sources(target,row));
  target.aliases=[...new Set([...names(target),...names(row)])];out.delete(key);
 }
 return [...out.values()];}
export async function readIndex(env,request,available){if(available??await vodAvailable(env))try{const meta=await env.DB.prepare('SELECT version, chunks FROM vod_identity_state WHERE id=1').first();if(meta){const {results}=await env.DB.prepare('SELECT payload FROM vod_identity_chunks WHERE version=? ORDER BY part').bind(meta.version).all();if(results.length===meta.chunks)return results.flatMap(r=>JSON.parse(r.payload));}}catch(e){console.warn('[identity read]',e.message)}const r=await (env.ASSETS?env.ASSETS.fetch(new URL('/catalog-index.json',request.url)):fetch(new URL('/catalog-index.json',request.url)));if(!r.ok)throw Error('Index unavailable');return mergeCatalog(await r.json(),[]).items;}
