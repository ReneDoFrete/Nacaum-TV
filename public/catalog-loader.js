(()=>{
 let pending;
 window.nacaumCatalog=()=>pending??=(async()=>{
   if(typeof Worker==='undefined') {const r=await fetch('/api/vod-index');return (r.ok?r:await fetch('/catalog-index.json')).json();}
   return new Promise((resolve,reject)=>{
     const w=new Worker('/catalog-worker.js');
     w.onmessage=({data})=>{w.terminate();data.error?reject(new Error(data.error)):resolve(data.items)};
     w.onerror=e=>{w.terminate();reject(new Error(e.message||'Catálogo indisponível'))};
   });
 })().catch(e=>{pending=null;throw e});
})();
