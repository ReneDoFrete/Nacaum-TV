import {loadCatalog} from './channel-catalog.js';
import {loadVouVer} from './vouver-catalog.js';
import {vodStatus} from '../functions/api/vod-extra.js';
const TTL=7200000;
const schema='CREATE TABLE IF NOT EXISTS channel_snapshots (kind TEXT NOT NULL, part INTEGER NOT NULL, payload TEXT NOT NULL, version TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(kind,part))';
async function init(env){await env.DB.prepare(schema).run();}
async function meta(env,kind){return env.DB.prepare('SELECT version,updated FROM channel_snapshots WHERE kind=? AND part=0').bind(kind).first();}
async function read(env,kind){const {results}=await env.DB.prepare('SELECT payload,version,updated FROM channel_snapshots WHERE kind=? ORDER BY part').bind(kind).all();return results.length?{channels:results.flatMap(r=>JSON.parse(r.payload)),version:results[0].version,updated:results[0].updated}:null;}
async function save(env,kind,channels,version){
 const parts=[];let chunk=[],size=0;const encoder=new TextEncoder();
 for(const c of channels){const n=encoder.encode(JSON.stringify(c)).length+1;if(n>500000)throw Error('Canal excede limite');if(size+n>500000&&chunk.length){parts.push(chunk);chunk=[];size=0;}chunk.push(c);size+=n;}
 if(chunk.length)parts.push(chunk);if(!parts.length||parts.length>90)throw Error('Snapshot fora dos limites');
 const now=Date.now();await env.DB.batch([env.DB.prepare('DELETE FROM channel_snapshots WHERE kind=?').bind(kind),...parts.map((p,i)=>env.DB.prepare('INSERT INTO channel_snapshots VALUES(?,?,?,?,?)').bind(kind,i,JSON.stringify(p),version,now))]);return {channels,version,updated:now};
}
async function original(env,request){const r=await env.ASSETS.fetch(new Request(new URL('/channels.json',request.url)));if(!r.ok)throw Error('channels.json indisponível');return r.json();}
export async function refreshChannels(env,request){
 await init(env);let base=await read(env,'base');
 if(!base||Date.now()-base.updated>=TTL){try{const channels=await loadCatalog(await original(env,request),env,{strict:true});base=await save(env,'base',channels,String(Date.now()));}catch(e){if(!base)throw e;console.warn('[channels base]',e.message);}}
 const status=await vodStatus(env);if(!status?.valid||!status.version)return {base:base.channels.length,vod:false};
 const version=base.version+':'+status.version;const old=await meta(env,'full');
 if(old?.version===version&&Date.now()-old.updated<TTL)return {unchanged:true};
 const channels=await loadVouVer(base.channels,env,{strict:true});const check=await vodStatus(env);if(!check?.valid||check.version!==status.version)throw Error('VOD mudou');
 await save(env,'full',channels,version);return {base:base.channels.length,total:channels.length};
}
export async function getChannels(env,request,noVod=false){
 let base;try{await init(env);base=await read(env,'base');}catch(e){console.warn('[channels D1]',e.message);}
 if(!base){
  const local=await original(env,request);
  try{const channels=await loadCatalog(local,env,{strict:true});
   base={channels,version:String(Date.now()),updated:Date.now()};
   try{base=await save(env,'base',channels,base.version);}catch(e){console.warn('[channels save base]',e.message);}
  }catch(e){console.warn('[channels Saimo]',e.message);return {channels:await loadCatalog(local,env),partial:true};}
 }
 if(noVod)return {channels:base.channels,partial:false};
 const status=await vodStatus(env);if(!status?.valid||!status.version)return {channels:base.channels,partial:status?.valid!==false};
 try{const full=await read(env,'full');if(full?.version===base.version+':'+status.version)return {channels:full.channels,partial:false};}catch(e){console.warn('[channels full]',e.message);}
 try{
  const channels=await loadVouVer(base.channels,env,{strict:true});
  const check=await vodStatus(env);
  if(!check?.valid||check.version!==status.version)return {channels:base.channels,partial:true};
  try{await save(env,'full',channels,base.version+':'+status.version);}catch(e){console.warn('[channels save full]',e.message);}
  return {channels,partial:false};
 }catch(e){console.warn('[channels VouVer]',e.message);return {channels:base.channels,partial:true};}
}

// Read one persisted part at a time; never resend the base sources.
export async function getVodChannelPage(env,request,part,expected){
 const status=await vodStatus(env);
 if(status?.valid!==true||!status.version)return {valid:status?.valid??null,channels:[],done:true};
 await init(env);
 const base=await meta(env,'base');
 let full=await meta(env,'full');
 if(!base||full?.version!==base.version+':'+status.version){
  await getChannels(env,request,false);full=await meta(env,'full');
 }
 if(!base||full?.version!==base.version+':'+status.version)throw Error('Snapshot VOD pendente');
 if(expected&&expected!==full.version)throw Error('Snapshot mudou');
 const row=await env.DB.prepare('SELECT payload,version FROM channel_snapshots WHERE kind=? AND part=?').bind('full',part).first();
 if(row&&row.version!==full.version)throw Error('Snapshot mudou');
 const channels=row?JSON.parse(row.payload).map(c=>({...c,sources:c.sources.filter(s=>s.name==='VouVer'||/vouver_player=/i.test(s.url||''))})).filter(c=>c.sources.length):[];
 return {valid:true,version:full.version,channels,done:!row,next:part+1};
}
