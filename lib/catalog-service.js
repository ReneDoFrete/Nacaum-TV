export async function catalogFetch(env,path,params=''){
 if(!env.VOD_CATALOG_URL||!env.VOUVER_TOKEN)return null;
 try{const r=await fetch(env.VOD_CATALOG_URL.replace(/\/$/,'')+path+(params?'?'+params:''),{headers:{Authorization:'Bearer '+env.VOUVER_TOKEN},signal:AbortSignal.timeout(30000)});if(r.ok)return r;await r.body?.cancel();}catch(e){console.warn('[CATALOG]',e.message)}return null;
}
export function catalogResponse(r,ttl=7200){return new Response(r.body,{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':`public, max-age=${ttl}`}})}
