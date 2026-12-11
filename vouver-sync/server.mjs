import http from 'node:http';
import fs from 'node:fs';
import readline from 'node:readline';
import {Readable} from 'node:stream';
import {createHash,timingSafeEqual} from 'node:crypto';
import {parseEntry} from '../lib/vouver-catalog.js';

const token=process.env.VOUVER_TOKEN;
if(!token)throw Error('VOUVER_TOKEN ausente');
const origin=(process.env.VOUVER_ORIGIN||'http://127.0.0.1:3099').replace(/\/$/,'');
const file=new URL('./cache.json',import.meta.url);
let snapshot={hash:'',entries:[]};
let busy=false,valid=false,status='Aguardando verificação',checkedAt=null;
try{snapshot=JSON.parse(fs.readFileSync(file,'utf8'))}catch{}

async function get(path,timeout=15000){
 const r=await fetch(origin+path,{headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(timeout),cache:'no-store'});
 if(!r.ok)throw Error('HTTP '+r.status);
 return r;
}
const isValid=c=>String(c?.status||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()==='credenciais validas'&&!!c.USER_IPTV&&!!c.PASS_IPTV;
async function sync(){
 if(busy)return;
 busy=true;
 try{
  const c=await (await get('/credenciais')).json();
  checkedAt=new Date().toISOString();
  status=String(c?.status||'Status não informado');
  if(!isValid(c)){
   valid=false;
   console.warn('[VouVer] Credenciais indisponíveis; catálogo VOD oculto:',status);
   return;
  }
  const hash=createHash('sha256').update(JSON.stringify([c.USER_IPTV,c.PASS_IPTV])).digest('hex');
  if(hash!==snapshot.hash||!snapshot.entries.length){
   const r=await get('/links',600000);
   const lines=readline.createInterface({input:Readable.fromWeb(r.body),crlfDelay:Infinity});
   let meta='',entries=[],first=true;
   for await(const line of lines){
    if(first){first=false;if(!line.trim().startsWith('#EXTM3U'))throw Error('M3U inválido');}
    if(line.startsWith('#EXTINF'))meta=line;
    else if(meta&&line.trim()&&!line.startsWith('#')){const e=parseEntry(meta,line.trim(),c);if(e)entries.push(e);meta='';}
   }
   if(!entries.length)throw Error('Lista vazia');
   const next={hash,entries},tmp=new URL('./cache.tmp',import.meta.url);
   fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600});fs.renameSync(tmp,file);
   snapshot=next;
   console.log('[VouVer] canais/fontes:',entries.length);
  }
  valid=true;
 }catch(e){valid=false;status='Verificação indisponível';console.error('[VouVer] catálogo temporariamente oculto:',e.message)}
 finally{busy=false;}
}
const send=(res,data)=>{res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store','X-VOD-Valid':String(valid)});res.end(JSON.stringify(data));};
http.createServer((req,res)=>{
 const a=Buffer.from(req.headers.authorization||''),b=Buffer.from('Bearer '+token);
 if(a.length!==b.length||!timingSafeEqual(a,b)){res.writeHead(401);return res.end();}
 if(req.method!=='GET'){res.writeHead(405);return res.end();}
 if(req.url==='/status')return send(res,{valid,status,checkedAt});
 if(req.url==='/vouver-catalog')return send(res,valid?snapshot.entries:[]);
 res.writeHead(404);res.end();
}).listen(Number(process.env.VOUVER_PORT||3101),'127.0.0.1');
sync();setInterval(sync,60000);
