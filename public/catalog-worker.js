importScripts('/vod-identity.js');
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
let pending, loadedAt=0;
const TTL=7200000;
function load(){if(loadedAt&&Date.now()-loadedAt>=TTL){pending=null;searchable=null;loadedAt=0;}return pending??=(async()=>{
 const r=await fetch('/api/vod-index',{signal:AbortSignal.timeout(90000)});
 if(!r.ok)throw Error('Catálogo indisponível');
 const items=VodIdentity.dedupe(await r.json());loadedAt=Date.now();return items;
})().catch(e=>{pending=null;throw e});}
let searchable;
onmessage=async({data:{id,op,q}})=>{try{
 const items=await load();
 if(op==='search'){
  searchable??=items.map(i=>norm(VodIdentity.names(i).join(' ')));
  const found=[];
  for(let n=0;n<items.length&&found.length<65;n++)if(searchable[n].includes(q))found.push(items[n]);
  postMessage({id,items:found});
 }else postMessage({id,items});
}catch(e){postMessage({id,error:e.message})}};
