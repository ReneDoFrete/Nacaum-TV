import {vodStatus} from './vod-extra.js';
export async function onRequestGet({env,request}){
 const kind=new URL(request.url).searchParams.get('kind');
 if(!['live','vod'].includes(kind))return new Response(null,{status:400});
 const headers={'Cache-Control':'no-store'};
 try{
  if(kind==='vod'){
   const v=await vodStatus(env);
   if(!v)return Response.json({valid:null,version:null,error:'verificação indisponível'},{status:503,headers});
   const valid=!!(v.version&&v.valid===true);
   return Response.json({valid,version:valid?String(v.version||''):null,confirmedAt:v.confirmedAt||null},{headers});
  }
  if(!env.VOUVER_SYNC_URL||!env.VOUVER_TOKEN)throw Error('Sync não configurado');
  const r=await fetch(env.VOUVER_SYNC_URL,{headers:{Authorization:'Bearer '+env.VOUVER_TOKEN},signal:AbortSignal.timeout(12000),cache:'no-store'});
  if(!r.ok)throw Error('Sync HTTP '+r.status);
  if(r.headers.get('X-VOD-Valid')!=='true')return Response.json({valid:false,sources:{}},{headers});
  const rows=await r.json();
  if(!Array.isArray(rows))throw Error('Catálogo inválido');
  const sources={};
  for(const e of rows){try{const u=new URL(e.source.url),m=u.pathname.match(/^\/live\/([^/]+)\/([^/]+)\/(\d+)\.m3u8$/);if(u.hostname==='crm1.cc'&&m)sources[m[3]]=e.source.url;}catch{}}
  return Response.json({valid:true,sources},{headers});
 }catch{return Response.json({valid:false,sources:{},error:'verificação indisponível'},{headers});}
}
