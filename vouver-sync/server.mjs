import http from 'node:http';
import fs from 'node:fs';
import readline from 'node:readline';
import {Readable} from 'node:stream';
import {createHash,timingSafeEqual} from 'node:crypto';
import {parseEntry} from '../lib/vouver-catalog.js';
const token=process.env.VOUVER_TOKEN;if(!token)throw Error('VOUVER_TOKEN ausente');
const origin=process.env.VOUVER_ORIGIN||'http://127.0.0.1:3099';
const file=new URL('./cache.json',import.meta.url);let snapshot={hash:'',entries:[]},busy=false;
try{snapshot=JSON.parse(fs.readFileSync(file,'utf8'))}catch{}
async function get(path){const r=await fetch(origin+path,{headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(600000)});if(!r.ok)throw Error('HTTP '+r.status);return r;}
async function sync(){if(busy)return;busy=true;try{const c=await (await get('/credenciais')).json();if(!c.USER_IPTV||!c.PASS_IPTV)throw Error('Credenciais vazias');const hash=createHash('sha256').update(JSON.stringify([c.USER_IPTV,c.PASS_IPTV])).digest('hex');if(hash===snapshot.hash&&snapshot.entries.length)return;const r=await get('/links');const lines=readline.createInterface({input:Readable.fromWeb(r.body),crlfDelay:Infinity});let meta='',entries=[],first=true;for await(const line of lines){if(first){first=false;if(!line.trim().startsWith('#EXTM3U'))throw Error('M3U inválido');}if(line.startsWith('#EXTINF'))meta=line;else if(meta&&line.trim()&&!line.startsWith('#')){const e=parseEntry(meta,line.trim(),c);if(e)entries.push(e);meta='';}}if(!entries.length)throw Error('Lista vazia');const next={hash,entries};const tmp=new URL('./cache.tmp',import.meta.url);fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600});fs.renameSync(tmp,file);snapshot=next;console.log('[VouVer] canais/fontes:',entries.length);}catch(e){console.error('[VouVer] falha; mantendo cache:',e.name);}finally{busy=false;}}
http.createServer((req,res)=>{const a=Buffer.from(req.headers.authorization||''),b=Buffer.from('Bearer '+token);if(a.length!==b.length||!timingSafeEqual(a,b)){res.writeHead(401);return res.end();}if(req.url!='/vouver-catalog'||req.method!=='GET'){res.writeHead(404);return res.end();}res.writeHead(snapshot.entries.length?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(snapshot.entries));}).listen(3101,'127.0.0.1');sync();setInterval(sync,60000);
