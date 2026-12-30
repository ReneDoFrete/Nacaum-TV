import {readIndex} from '../../lib/vod-identities.js';
import {onRequestGet as summary} from './vod-summary.js';
import {extra,vodAvailable} from './vod-extra.js';
import {mergeCatalog} from '../../lib/vod-merge.js';
export async function onRequestGet({env,request}){
 if(new URL(request.url).searchParams.has('counts'))return summary({env,request});
 const available=await vodAvailable(env);
 if(!available)return Response.json(await readIndex(env,request,false),{headers:{'Cache-Control':'no-store'}});
 try{const state=await env.DB.prepare('SELECT version FROM vod_identity_state WHERE id=1').first();if(state)return Response.json(await readIndex(env,request,true),{headers:{'Cache-Control':'no-store'}});}catch{}
 const asset=path=>env.ASSETS?env.ASSETS.fetch(new URL(path,request.url)):fetch(new URL(path,request.url));
 const [r,s,added]=await Promise.all([asset('/catalog-index.json'),asset('/vod-category-snapshot.json'),extra(env,'/catalog')]);
 if(!r.ok)return Response.json({error:'Índice indisponível'},{status:503});
 const old=await r.json(),snapshot=s.ok?await s.json():{};
 const result=mergeCatalog(old,Array.isArray(added)?added:[],snapshot.categories||[]);
 const countsOnly=new URL(request.url).searchParams.has('counts');
 return Response.json(countsOnly?{counts:result.counts,added:result.added,complete:Array.isArray(added)}:result.items,{headers:{'Cache-Control':Array.isArray(added)?'no-store':'no-store'}});
}
