import {extra} from './vod-extra.js';
export async function onRequestGet({env,request}){
 const kind=new URL(request.url).searchParams.get('kind');
 if(!['live','vod'].includes(kind))return new Response(null,{status:400});
 const key=new Request(new URL('/api/stream-generation?kind='+kind,request.url));
 try{const cached=await caches.default.match(key);if(cached)return cached;
 let data;
 if(kind==='vod'){const v=await extra(env,'/version');if(!v?.version)throw Error();data={version:String(v.version)}}
 else {const r=await fetch(env.VOUVER_SYNC_URL,{headers:{Authorization:'Bearer '+env.VOUVER_TOKEN},signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error();const rows=await r.json();if(!Array.isArray(rows)||!rows.length)throw Error();const sources={};for(const e of rows){const u=new URL(e.source.url);const m=u.pathname.match(/^\/live\/([^/]+)\/([^/]+)\/(\d+)\.m3u8$/);if(u.hostname==='crm1.cc'&&m)sources[m[3]]=e.source.url}if(!Object.keys(sources).length)throw Error();data={sources}}
 const out=Response.json(data,{headers:{'Cache-Control':'public, max-age=15'}});await caches.default.put(key,out.clone());return out;
 }catch{return Response.json({error:'indisponível'},{status:503,headers:{'Cache-Control':'no-store'}})}
}
