import http from 'node:http';
import fs from 'node:fs';
import {createHash,timingSafeEqual} from 'node:crypto';
import {mergeCatalog,categories} from '../lib/vod-merge.js';
const token=process.env.VOUVER_TOKEN;
if(!token)throw Error('VOUVER_TOKEN obrigatório');
const origin=(process.env.VOD_LOCAL_URL||'http://127.0.0.1:3102').replace(/\/$/,'');
const read=p=>JSON.parse(fs.readFileSync(new URL('../public/'+p,import.meta.url),'utf8'));
const original=read('catalog-index.json'), snapshot=read('vod-category-snapshot.json'), base=read('category-summary-base.json');
const baseHash=createHash('sha256').update(JSON.stringify([original,snapshot,base])).digest('hex');
let current,busy=false;
const get=async p=>{const r=await fetch(origin+p,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(120000)});if(!r.ok)throw Error('VOD HTTP '+r.status);return r.json()};
async function refresh(){if(busy)return;busy=true;try{
 const v=await get('/version');if(!v.version||v.valid===false)throw Error('VOD ainda indisponível');
 const version=baseHash+':'+v.version;if(current?.version===version)return;
 const added=await get('/catalog');if(!Array.isArray(added)||!added.length)throw Error('Catálogo vazio');
 const clean=added.map(({sources,episodes,...x})=>x);
 const result=mergeCatalog(original,clean,snapshot.categories||[]);
 const known=[...original,...(snapshot.categories||[]).map(([k,title,tags])=>({type:k==='f'?'movie':'series',title,categories:tags}))];
 const totals=mergeCatalog(known,clean);
 const baseline=Object.fromEntries(categories.map(c=>[c,Number(snapshot.counts?.[c]||base.counts?.[c]||0)]));
 const counts=Object.fromEntries(categories.map(c=>[c,baseline[c]+totals.added[c]]));
 if((await get('/version')).version!==v.version)throw Error('Versão mudou');
 const ids=new Map(), names=new Map();const norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 for(const x of result.items){const k=x.type==='movie'?'movie':'tv';if(x.tmdbId)ids.set(k+':'+x.tmdbId,x);for(const n of new Set([x.title,...(x.aliases||[])])){const key=k+':'+norm(n);if(!names.has(key))names.set(key,x);else if(names.get(key)!==x)names.set(key,null);}}
 current={version,body:Buffer.from(JSON.stringify(result.items)),summary:{version,baseline,counts,added:totals.added,covers:base.covers,updatedAt:new Date().toISOString()},ids,names,norm};
 console.log('[CATALOG]',result.items.length,'títulos',version);
 }catch(e){console.warn('[CATALOG] Último catálogo preservado:',e.message)}finally{busy=false}}
const send=(res,data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(Buffer.isBuffer(data)?data:JSON.stringify(data))};
http.createServer((req,res)=>{const a=Buffer.from(req.headers.authorization||''),b=Buffer.from('Bearer '+token);if(a.length!==b.length||!timingSafeEqual(a,b))return send(res,{},401);if(req.method!=='GET')return send(res,{},405);const u=new URL(req.url,'http://localhost');if(!current)return send(res,{error:'Catálogo inicializando'},503);if(u.pathname==='/catalog')return send(res,current.body);if(u.pathname==='/summary')return send(res,current.summary);if(u.pathname==='/version')return send(res,{version:current.version});if(u.pathname==='/identity'){const k=u.searchParams.get('kind')==='movie'?'movie':'tv';return send(res,current.ids.get(k+':'+u.searchParams.get('id'))||current.names.get(k+':'+current.norm(u.searchParams.get('title')))||{});}return send(res,{},404)}).listen(Number(process.env.CATALOG_PORT||3103),'127.0.0.1');
refresh();setInterval(refresh,60000);
