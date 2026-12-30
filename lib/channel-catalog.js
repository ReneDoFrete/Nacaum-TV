import { loadBases, expandSources } from './saimo-bases.js';
import { fetchSaimo } from './saimo-cofre.js';
export const CATALOG_URL = 'https://mix-canais.pages.dev/catalogo.txt'; // caminho lógico, não requisitado diretamente
const normalize = s => String(s || '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\+/g,' plus ').replace(/[^a-z0-9]+/g,' ').trim().replace(/\b0+(\d+)\b/g,'$1');
export function parseCatalog(text, bases = new Map()) {
  const channels = []; let channel, source;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(); if (!line || line.startsWith('#')) continue;
    const i = line.indexOf(':'); if (i < 0) continue;
    const field = line.slice(0,i).trim().toLowerCase(), value = line.slice(i+1).trim();
    if (field === 'canal') { channel = {name:value, category:'Geral', logo:'', sources:[]}; channels.push(channel); source = null; }
    else if (channel && field === 'categoria') channel.category = value;
    else if (channel && field === 'logo') channel.logo = value;
    else if (channel && field === 'fonte') { source = null; const resolved = expandSources(value, bases, false)[0]; if (!resolved) continue; try { const u = new URL(resolved); if (!['http:','https:'].includes(u.protocol)) continue; } catch { continue; } source = {url:resolved,quality:'',referer:'',userAgent:'',key:''}; channel.sources.push(source); }
    else if (source) { const key = {qualidade:'quality',referer:'referer',agente:'userAgent',nome:'name',chave:'key'}[field]; if (key) source[key] = value; }
  }
  return channels.filter(c=>c.name && c.sources.length);
}
export function mergeCatalog(base, incoming) {
  const result = structuredClone(base.filter(c=>normalize(c.name)!=='globo')); const names = new Map(); const ids = new Set(result.map(c=>c.id));
  for (const c of result) if (!names.has(normalize(c.name))) names.set(normalize(c.name),c);
  const replaced = new Set();
  for (const item of incoming) {
    const name = normalize(item.name); if (!name || name==='globo') continue;
    let c = names.get(name);
    if (!c) { const stem = 'saimo-'+name.replace(/ /g,'-'); let id=stem,n=2; while(ids.has(id)) id=stem+'-'+n++; ids.add(id); c={id,name:item.name,category:item.category,logo:item.logo,sources:[]}; result.push(c); names.set(name,c); }
    if (!replaced.has(c.id)) { c.sources = []; replaced.add(c.id); }
    c.sources ||= []; if (!c.logo) c.logo=item.logo;
    const seen = new Set(c.sources.map(s=>s.url));
    for (const s of item.sources) if (!seen.has(s.url)) { c.sources.push({...s}); seen.add(s.url); }
  }
  return result;
}
let lastGood = null;
export async function loadCatalog(base, env, {strict=false}={}) {
  try {
    const r = await fetchSaimo('canais', 'catalogo.txt', env, { cache: 'no-store', headers: {'Cache-Control':'no-cache'}, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('HTTP '+r.status);
    const parsed = parseCatalog(await r.text(), await loadBases('canais', env));
    if (!parsed.length) throw new Error('Catálogo vazio');
    lastGood = parsed;
    return mergeCatalog(base, parsed);
  } catch (e) {
    console.warn('[catalogo]', e.message);
    if(strict)throw e;
    if(lastGood?.length)return mergeCatalog(base,lastGood);
    // Backup independente: o catálogo público remoto continua sendo a fonte prioritária.
    try{
      const url=new URL('/saimo-fallback.txt','https://nacaumtv.pages.dev');
      const response=env?.ASSETS?await env.ASSETS.fetch(new Request(url)):null;
      if(response?.ok){const saved=parseCatalog(await response.text());if(saved.length)return mergeCatalog(base,saved)}
    }catch(err){console.warn('[catalogo] backup indisponível',err.message)}
    return base;
  }
}
