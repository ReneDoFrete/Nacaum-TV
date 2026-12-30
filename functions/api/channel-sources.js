import { vodAvailable } from './vod-extra.js';
import { mergeVouVer } from '../../lib/vouver-catalog.js';
export async function onRequestGet({request,env}) {
 const headers={'Cache-Control':'no-store'};
 const id=new URL(request.url).searchParams.get('id');
 if(!id||id.length>200)return Response.json({error:'id inválido'},{status:400,headers});
 try {
  if(!await vodAvailable(env))return Response.json({sources:[]},{headers});
  const [baseResponse, upstream]=await Promise.all([env.ASSETS.fetch(new URL('/channels.json',request.url)),fetch(env.VOUVER_SYNC_URL,{headers:{Authorization:`Bearer ${env.VOUVER_TOKEN}`},signal:AbortSignal.timeout(10000)})]);
  if(!baseResponse.ok||!upstream.ok)throw Error('upstream');
  if(upstream.headers.get('X-VOD-Valid')!=='true')return Response.json({sources:[]},{headers});
  const base=await baseResponse.json(), rows=await upstream.json();
  if(!Array.isArray(rows)||!rows.length)throw Error('catalog');
  const channel=mergeVouVer(base,rows).find(c=>c.id===id);
  return Response.json({sources:channel?.sources.filter(s=>s.name==='VouVer')||[]},{headers});
 }catch{return Response.json({error:'indisponível'},{status:503,headers});}
}
