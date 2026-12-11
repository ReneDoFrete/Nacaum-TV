(()=>{
 let pending,worker,seq=0;
 const requests=new Map();
 const fetchAll=()=>fetch('/api/vod-index',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Catálogo indisponível');return r.json()});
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
  pending=null;
  if(worker){worker.terminate();worker=null;}
  for(const r of requests.values())r.reject(new Error('Catálogo atualizado'));
  requests.clear();
  window.dispatchEvent(new Event('nacaum-catalog-invalidated'));
 };
 window.nacaumCatalog=()=>pending??=(typeof Worker==='undefined'?fetchAll():call('all')).catch(e=>{pending=null;throw e});
 window.nacaumSearchCatalog=async q=>typeof Worker!=='undefined'?call('search',q):(await window.nacaumCatalog()).filter(i=>String(i.title).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(q)).slice(0,65);
 window.nacaumYield=()=>new Promise(r=>setTimeout(r,0));
})();
