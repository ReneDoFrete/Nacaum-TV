import {catalogFetch} from './catalog-service.js';
import {identify} from './saimo-fichas.js';
export const norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const kind=x=>x.type==='movie'?'movie':'tv';
export const names=x=>[...new Set([x.title,...(x.aliases||[])].filter(Boolean))];
export const sources=(...rows)=>Object.fromEntries(['dub','leg'].map(k=>[k,[...new Set(rows.flatMap(x=>x?.[k]||[]))]]));
export function lookup(items){const ids=new Map(),titles=new Map();for(const x of items){if(x.tmdbId)ids.set(kind(x)+':'+x.tmdbId,x);for(const n of names(x)){const k=kind(x)+':'+norm(n);if(!titles.has(k))titles.set(k,x);else if(titles.get(k)!==x)titles.set(k,null)}}return (type,title,id)=>ids.get(type+':'+id)||titles.get(type+':'+norm(title))||null;}
export function groupRows(rows,items,fichas){const find=lookup(items),out=new Map();for(const raw of rows){const r=fichas?identify(raw,'movie',fichas):raw;const x=find('movie',r.title,r.tmdbId);const id=r.tmdbId||x?.tmdbId||null;const key=id?'id:'+id:'title:'+norm(x?.title||r.title);const old=out.get(key);out.set(key,{title:old?.title||x?.title||r.title,tmdbId:id,aliases:[...new Set([...(old?.aliases||[]),r.title,...(r.aliases||[]),...(x?names(x):[])])],...sources(old,r)});}return [...out.values()];}
export async function readIndex(env,request){const r=await catalogFetch(env,'/catalog');if(r)return r.json();throw Error('Catalog unavailable');}
