import {extra} from './vod-extra.js';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
function profile(request){const u=request.headers.get('User-Agent')||'';return 'v2:'+u.slice(0,509)}
export async function onRequestPost({request,env}){
 try{
  if(request.headers.get('Origin')!==new URL(request.url).origin)return reply({},403);
  const body=await request.json();const ids=body.ids;
  if(!Array.isArray(ids)||ids.length>200||!ids.every(x=>typeof x==='string'&&/^(saimo|vod):[a-f0-9]{64}$/.test(x)))return reply({},400);
  const now=Date.now(),p=profile(request),v=ids.some(x=>x.startsWith('vod:'))?await extra(env,'/version'):null;
  const generation=id=>id.startsWith('vod:')?(v?.version?String(v.version):null):String(Math.floor(now/1200000));
  if(body.action==='fail'||body.action==='ok'){
   if(ids.length!==1)return reply({},400);const id=ids[0],g=generation(id);
   if(body.action==='ok')await env.DB.prepare('DELETE FROM vod_video_health WHERE source_hash=? AND profile=?').bind(id,p).run();
   else if(g)await env.DB.prepare('INSERT INTO vod_video_health VALUES(?,?,?,?) ON CONFLICT(source_hash,profile) DO UPDATE SET generation=excluded.generation,expires=excluded.expires').bind(id,p,g,id.startsWith('vod:')?now+86400000:(Math.floor(now/1200000)+1)*1200000).run();
   return reply({ok:true});
  }
  const blocked=[];for(let i=0;i<ids.length;i+=80){const part=ids.slice(i,i+80);const {results}=await env.DB.prepare(`SELECT source_hash,generation FROM vod_video_health WHERE profile=? AND expires>? AND source_hash IN (${part.map(()=>'?').join(',')})`).bind(p,now,...part).all();for(const r of results)if(r.generation===generation(r.source_hash))blocked.push(r.source_hash)}
  return reply({blocked});
 }catch(e){return reply({error:'health unavailable'},503)}
}
