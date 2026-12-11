import { vodFetch, vodAvailable } from './vod-extra.js';
import { onRequest as proxy } from './proxy2.js';
export async function onRequest(context) {
  const {env,request}=context;
  if (!['GET','HEAD'].includes(request.method)) return new Response('Método inválido',{status:405});
  const id=new URL(request.url).searchParams.get('id');
  if (!/^[a-f0-9]{32}$/.test(id||'')) return new Response('ID inválido',{status:400});
  try {
    if(!await vodAvailable(env))return new Response('Naçaum TV: servidor VOD temporariamente indisponível',{status:503,headers:{'Cache-Control':'no-store'}});
    const r=await vodFetch(env,'/resolve',new URLSearchParams({id}).toString());
    if (!r?.ok) return new Response('Fonte indisponível',{status:r?.status===404?404:503});
    const {url}=await r.json();
    const target=new URL(url);
    if(target.hostname!=='crm1.cc'||!['http:','https:'].includes(target.protocol)||!/^\/(movie|series)\//.test(target.pathname)) return new Response('Fonte inválida',{status:502});
    const internal=new URL('/api/proxy2',request.url);internal.searchParams.set('url',target.href);
    return await proxy({...context,request:new Request(internal,{method:request.method,headers:request.headers})});
  } catch {return new Response('Fonte indisponível',{status:502});}
}
