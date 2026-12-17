import {onRequestGet as originalCounts} from './ondemand.js';
import {extra,vodAvailable} from './vod-extra.js';
import {mergeCatalog,categories} from '../../lib/vod-merge.js';
const asset=(env,request,path)=>env.ASSETS?env.ASSETS.fetch(new URL(path,request.url)):fetch(new URL(path,request.url));
const read=async(env,request,path)=>{const r=await asset(env,request,path);if(!r.ok)throw Error('Asset indisponível');return r.json()};
const response=x=>Response.json(x,{headers:{'Cache-Control':'no-store'}});
const cachedResponse=x=>Response.json(x,{headers:{'Cache-Control':'public, max-age=300'}});
async function saved(env){return env.DB.prepare('SELECT payload, version FROM vod_summary WHERE id=1').first()}
export async function onRequestGet({env,request}){
 if(!await vodAvailable(env)){const base=await read(env,request,'/category-summary-base.json');return cachedResponse({...base,added:Object.fromEntries(categories.map(c=>[c,0])),vodUnavailable:true});}
 try{const row=await saved(env);if(row){const data=JSON.parse(row.payload);if(data.updatedAt&&data.counts&&data.added)return cachedResponse({...data,stale:!row.version.startsWith('original-counts-v4:')});}}catch(e){console.warn('VOD summary read',e.message)}
 return cachedResponse({...await read(env,request,'/category-summary-base.json'),pending:true});
}
export async function onRequestPost({env,request}){
 if(!env.EVENTS_CRON_SECRET||request.headers.get('Authorization')!==`Bearer ${env.EVENTS_CRON_SECRET}`)return new Response('Unauthorized',{status:401});
 if(!await vodAvailable(env))return Response.json({error:'Credenciais VOD inválidas'},{status:503});
 try{
 const [base,v,row]=await Promise.all([read(env,request,'/category-summary-base.json'),extra(env,'/version'),saved(env)]);
 if(!v?.version)return Response.json({error:'VOD version unavailable'},{status:503});
 const version=base.version+':'+v.version;
 if(row?.version===version)return response({unchanged:true});
 console.log('[VOD] Refresh',version);
 const [original,snapshot,added]=await Promise.all([read(env,request,'/catalog-index.json'),read(env,request,'/vod-category-snapshot.json'),extra(env,'/catalog')]);
 if(!Array.isArray(added)||!added.length)throw Error('VOD indisponível');
 const known=[...original,...(snapshot.categories||[]).map(([k,title,tags])=>({type:k==='f'?'movie':'series',title,categories:tags}))];
 const result=mergeCatalog(known,added);
 console.log('[VOD] Added',JSON.stringify(result.added));
 const check=await extra(env,'/version');if(check?.version!==v.version)throw Error('VOD mudou durante atualização');
 const originalResponse=await originalCounts({env,request:new Request(new URL('/api/ondemand?counts=1',request.url))});
 const originalData=originalResponse.ok?await originalResponse.json():{};
 const remote=originalData.counts||{};
 if(!originalResponse.ok)console.warn('[VOD] Usando snapshot original');
 const baseline=Object.fromEntries(categories.map(c=>[c,Math.max(Number(snapshot.counts?.[c]||0),Number(remote[c]||0))]));
 if(!categories.every(c=>Number.isFinite(baseline?.[c])))throw Error('Contagem original inválida');
 const counts=Object.fromEntries(categories.map(c=>[c,baseline[c]+result.added[c]]));
 const payload={version,baseline,counts,added:result.added,covers:base.covers,updatedAt:new Date().toISOString()};
 await env.DB.prepare('INSERT INTO vod_summary(id,version,payload) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version,payload=excluded.payload').bind(version,JSON.stringify(payload)).run();
 return response({updated:true,counts:payload.counts,added:payload.added});
 }catch(e){console.error('VOD summary refresh',e.message);return Response.json({error:'Refresh failed',detail:e.message},{status:503})}
}
