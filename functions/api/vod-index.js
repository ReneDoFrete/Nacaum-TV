import {onRequestGet as summary} from './vod-summary.js';
import {catalogFetch,catalogResponse} from '../../lib/catalog-service.js';
export async function onRequestGet({env,request}){
 if(new URL(request.url).searchParams.has('counts'))return summary({env,request});
 const r=await catalogFetch(env,'/catalog');if(r)return catalogResponse(r);
 // Não substitui silenciosamente o catálogo completo por uma versão antiga.
 return Response.json({error:'Catálogo temporariamente indisponível'},{status:503,headers:{'Cache-Control':'no-store'}});
}
