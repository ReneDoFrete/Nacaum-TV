import {cachedVodStatus} from './vod-status-cache.js';
// O serviço VOD valida suas próprias credenciais e geração.
export async function vodFetch(env,path,params='',headers={},method='GET'){
 if(!env.VOD_SYNC_URL||!env.VOUVER_TOKEN)return null;
 return fetch(env.VOD_SYNC_URL.replace(/\/$/,'')+path+(params?'?'+params:''),{
  method,headers:{...headers,Authorization:'Bearer '+env.VOUVER_TOKEN},
  signal:AbortSignal.timeout(20000),cache:'no-store'
 });
}
export async function extra(env,path,params=''){
 try{
  if(path!=='/version'&&!await vodAvailable(env))return null;
  const r=await vodFetch(env,path,params);
  if(!r?.ok){if(path==='/version')console.warn('[VOD probe] HTTP',r?.status||'sem configuração');return null;}
  return await r.json();
 }catch(e){if(path==='/version')console.warn('[VOD probe]',e.message);return null;}
}
export async function vodStatus(env){
 try{return await cachedVodStatus(env,()=>extra(env,'/version'));}catch(e){console.warn('[VOD status]',e.message);return null;}
}
export async function vodAvailable(env){
 const v=await vodStatus(env);
 return !!(v?.version&&v.valid===true);
}
export async function onRequestGet({env,request}){
 const p=new URL(request.url).searchParams,details=p.has('title')||p.has('id');
 return Response.json(await extra(env,details?'/sources':'/catalog',p.toString())||(details?{}:[]),{headers:{'Cache-Control':'no-store'}});
}
