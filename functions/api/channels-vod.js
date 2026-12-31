import {getVodChannelPage} from '../../lib/channel-snapshot.js';
export async function onRequestGet({env,request}){
 const q=new URL(request.url).searchParams,part=Number(q.get('part')||0);
 if(!Number.isInteger(part)||part<0||part>90)return new Response('Invalid part',{status:400});
 try{return Response.json(await getVodChannelPage(env,request,part,q.get('version')),{headers:{'Cache-Control':'no-store'}})}catch(e){console.warn('[channels-vod]',e.message);return Response.json({error:'Catálogo VOD pendente'},{status:503,headers:{'Cache-Control':'no-store'}})}
}
