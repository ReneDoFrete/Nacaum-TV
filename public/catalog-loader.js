(()=>{
 let pending,worker,seq=0,loadedAt=0;
 const TTL=7200000;
 const requests=new Map();
 const fetchAll=()=>fetch('/api/vod-index').then(r=>{if(!r.ok)throw Error('Catálogo indisponível');return r.json()});
 function call(op,q){
  return new Promise((resolve,reject)=>{
   if(!worker){
    worker=new Worker('/catalog-worker.js');
    worker.onmessage=({data})=>{const r=requests.get(data.id);if(!r)return;requests.delete(data.id);data.error?r.reject(new Error(data.error)):r.resolve(data.items)};
    worker.onerror=e=>{for(const r of requests.values())r.reject(new Error(e.message||'Catálogo indisponível'));requests.clear();worker.terminate();worker=null};
   }
   const id=++seq;requests.set(id,{resolve,reject});worker.postMessage({id,op,q});
  });
 }
 window.nacaumInvalidateCatalog=()=>{
  pending=null;loadedAt=0;
  if(worker){worker.terminate();worker=null;}
  for(const r of requests.values())r.reject(new Error('Catálogo atualizado'));
  requests.clear();
  window.dispatchEvent(new Event('nacaum-catalog-invalidated'));
 };
 window.nacaumCatalog=()=>{if(loadedAt&&Date.now()-loadedAt>=TTL){pending=null;loadedAt=0;}return pending??=(typeof Worker==='undefined'?fetchAll():call('all')).then(items=>{loadedAt=Date.now();return items}).catch(e=>{pending=null;throw e});};
 window.nacaumSearchCatalog=async q=>typeof Worker!=='undefined'?call('search',q):(await window.nacaumCatalog()).filter(i=>String(i.title).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(q)).slice(0,65);
 window.nacaumYield=()=>new Promise(r=>setTimeout(r,0));
})();
