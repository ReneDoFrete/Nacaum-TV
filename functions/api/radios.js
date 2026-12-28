import { fetchSaimo } from '../../lib/saimo-cofre.js';

const valid=s=>{try{return ['http:','https:'].includes(new URL(s).protocol)}catch{return false}};
export function parseRadios(text){const seen=new Set();return text.split(/\r?\n/).flatMap(line=>{const [name='',url='',logo='']=line.split('|').map(s=>s.trim());if(!name||!valid(url)||seen.has(name))return [];seen.add(name);return [{name,url,logo:valid(logo)?logo:''}]})}
export async function onRequestGet({request,env}){try{const key=new Request(new URL('/api/radios',request.url));const cached=await caches.default.match(key);if(cached)return cached;const r=await fetchSaimo('canais','radios.txt',env,{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();const rows=parseRadios(await r.text());if(rows.length<10)throw Error();const out=Response.json(rows,{headers:{'Cache-Control':'public, max-age=300'}});await caches.default.put(key,out.clone());return out}catch{return Response.json({error:'Lista indisponível'},{status:503})}}
