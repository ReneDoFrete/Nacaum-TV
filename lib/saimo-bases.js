import { fetchSaimo } from './saimo-cofre.js';
// Cada catálogo possui seu próprio índice; nunca misturar IDs de canais e VOD.
const TTL = 2 * 60 * 60 * 1000;
const cache = new Map();
const pending = new Map();
export function parseBases(text) {
  const bases = new Map();
  for (const line of text.split(/\r?\n/)) {
    const m = line.trim().match(/^base:\s*(\d+)\s+(https?:\/\/\S+)$/i);
    if (!m) continue;
    try { const u = new URL(m[2]); if (u.hostname.endsWith('.invalid')) continue;
      bases.set(Number(m[1]), m[2].replace(/\/?$/, '/'));
    } catch {}
  }
  return bases;
}
export async function loadBases(kind, env) {
  // fetchSaimo calcula HMAC, baixa SX1, autentica AES-GCM e descompacta gzip.
  const old = cache.get(kind);
  if (old && Date.now() - old.at < TTL) return old.bases;
  if (pending.has(kind)) return pending.get(kind);
  const job = (async () => {
    try {
      const r = await fetchSaimo(kind, 'indice.txt', env, {signal:AbortSignal.timeout(15000),cf:{cacheTtl:7200,cacheEverything:true}});
      const bases = parseBases(await r.text());
      if (!bases.size) throw new Error('Índice sem bases válidas');
      cache.set(kind, {at:Date.now(), bases}); return bases;
    } catch (e) { console.warn('[Saimo índice]', kind, e.message); return old?.bases || new Map(); }
  })();
  pending.set(kind, job);
  try { return await job; } finally { pending.delete(kind); }
}
export function expandSources(raw, bases, vod = true) {
  const direct = [], compact = [];
  for (const item of String(raw || '').split(',')) {
    const part = item.trim().replace(/\\:/g, ':');
    if (/^https?:\/\//i.test(part)) { direct.push(part); continue; }
    const m = part.match(/^(\d+):(.+)$/); if (!m) continue;
    const base = bases.get(Number(m[1])), rest = m[2];
    if (!base || /[\s\\#]/.test(rest) || rest.startsWith('/') || rest.includes('..') || rest.includes('://')) continue;
    // VodFormato.kt acrescenta .mp4 quando o identificador não contém extensão.
    const q = rest.indexOf('?'); const path = q < 0 ? rest : rest.slice(0,q);
    compact.push(base + path + (vod && !path.includes('.') ? '.mp4' : '') + (q < 0 ? '' : rest.slice(q)));
  }
  return [...new Set([...direct, ...compact])];
}
