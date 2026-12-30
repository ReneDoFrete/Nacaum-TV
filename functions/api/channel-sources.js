import {getChannels} from '../../lib/channel-snapshot.js';
export async function onRequestGet({request,env}){
 const id=new URL(request.url).searchParams.get('id');const headers={'Cache-Control':'no-store'};
 if(!id||id.length>200)return Response.json({error:'id inválido'},{status:400,headers});
 try{const {channels}=await getChannels(env,request);return Response.json({sources:channels.find(c=>c.id===id)?.sources.filter(s=>s.name==='VouVer')||[]},{headers});}catch{return Response.json({error:'indisponível'},{status:503,headers});}
}
