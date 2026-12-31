import { parseCatalog } from '../../lib/channel-catalog.js';
import { fetchSaimo } from '../../lib/saimo-cofre.js';
import { loadBases } from '../../lib/saimo-bases.js';

const slug = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export async function onRequestGet({ env }) {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const r = await fetchSaimo('canais', 'restritos.txt', env, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    const used = new Set();
    const channels = parseCatalog(await r.text(), await loadBases('canais', env)).map(c => {
      const stem = 'adulto18-' + slug(c.name);
      let id = stem, n = 2;
      while (used.has(id)) id = stem + '-' + n++;
      used.add(id);
      return { ...c, id, category: '+18', adult: true };
    });
    if (!channels.length) throw new Error('restritos.txt vazio');
    return Response.json(channels, { headers });
  } catch (e) {
    console.warn('[restritos]', e.message);
    return Response.json({ error: 'Canais +18 indisponíveis' }, { status: 503, headers });
  }
}
