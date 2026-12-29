import {catalogFetch,catalogResponse} from '../../lib/catalog-service.js';
export async function onRequestGet({env,request}){
 const r=await catalogFetch(env,'/summary');if(r)return catalogResponse(r);
 const url=new URL('/category-summary-base.json',request.url);const base=await (env.ASSETS?env.ASSETS.fetch(url):fetch(url));
 return Response.json({...await base.json(),pending:true},{headers:{'Cache-Control':'no-store'}});
}
export async function onRequestPost({env,request}){
 if(!env.EVENTS_CRON_SECRET||request.headers.get('Authorization')!==`Bearer ${env.EVENTS_CRON_SECRET}`)return new Response('Unauthorized',{status:401});
 const r=await catalogFetch(env,'/version');return r?Response.json({managedBy:'VPS',...await r.json()}):Response.json({error:'VPS indisponível'},{status:503});
}
