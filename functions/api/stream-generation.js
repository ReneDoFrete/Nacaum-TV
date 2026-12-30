import {vodStatus} from './vod-extra.js';
export async function onRequestGet({env,request}){
 const kind=new URL(request.url).searchParams.get('kind');
 if(!['live','vod'].includes(kind))return new Response(null,{status:400});
 const headers={'Cache-Control':'no-store'};
 const v=await vodStatus(env);
 if(!v)return Response.json({valid:null,version:null,error:'verificação indisponível'},{status:503,headers});
 const valid=!!(v.version&&v.valid===true);
 return Response.json({valid,version:valid?String(v.version):null,confirmedAt:v.confirmedAt||null},{headers});
}
