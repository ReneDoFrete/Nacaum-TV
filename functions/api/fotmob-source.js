const ORIGIN='https://www.fotmob.com';
const PAGE=ORIGIN+'/pt-BR/tv-guide/br';
let buildId='jDVz5RhyX_3L5e1thgBvF';
const headers={'Accept-Language':'pt-BR,pt;q=0.9,en;q=0.8'};
async function request(url,accept){
 const r=await fetch(url,{headers:{...headers,Accept:accept},signal:AbortSignal.timeout(14000)});
 if(!r.ok)throw Error(`FotMob HTTP ${r.status}`);
 return r;
}
export function guideGroups(data){
 const root=data?.pageProps??data?.props?.pageProps??data;
 const groups=[]; const seen=new Set();
 function walk(v){
  if(!v||typeof v!=='object'||seen.has(v))return;
  seen.add(v);
  if(Array.isArray(v.matches)&&v.matches.some(m=>m?.home&&m?.away&&Array.isArray(m.channels)))groups.push(v);
  else if(Array.isArray(v)&&v.some(m=>m?.home&&m?.away&&Array.isArray(m.channels)))groups.push({matches:v});
  for(const x of Object.values(v))walk(x);
 }
 walk(root);
 if(!groups.length){
  // Reconhece listas vazias apenas quando a estrutura do guia é identificável.
  const keys=Object.keys(root||{});
  if(!keys.some(k=>/tvguide|tvlistings|matches|leagues|^\d{4}-\d{2}-\d{2}$/.test(k.toLowerCase())))throw Error('Estrutura do guia FotMob não reconhecida');
 }
 return groups;
}
export async function fetchFotmobGuide(env={}){
 const json=async()=>{const r=await request(`${ORIGIN}/_next/data/${buildId}/pt-BR/tv-guide/br.json`,'application/json');const d=await r.json();guideGroups(d);return d;};
 try{return await json();}catch(first){
  try{
   const html=await (await request(PAGE,'text/html')).text();
   const match=html.match(/<script\b[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
   if(!match)throw Error('NEXT_DATA ausente');
   const d=JSON.parse(match[1]);
   if(typeof d.buildId==='string'&&/^[\w-]+$/.test(d.buildId))buildId=d.buildId;
   try{return await json();}catch{guideGroups(d);return d;}
  }catch(second){
   const relay=String(env.FOTMOB_RELAY_URL||'').trim();
   if(relay){const r=await fetch(relay,{headers:env.FOTMOB_RELAY_TOKEN?{Authorization:`Bearer ${env.FOTMOB_RELAY_TOKEN}`}:{},signal:AbortSignal.timeout(20000)});if(r.ok){const d=await r.json();guideGroups(d);return d;}}
   throw Error(`FotMob JSON: ${first.message}; página pública: ${second.message}`);
  }
 }
}
