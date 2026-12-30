// Cache compartilhado na borda do Cloudflare para respostas públicas do catálogo.
// Não cacheia presença online, reprodução, proxies nem endpoints POST.
// Não compartilha Promises entre requisições: Workers pode encerrar o ciclo
// de vida de uma requisição antes da resolução de uma Promise criada por outra.

function ttlFor(request) {
  const url = new URL(request.url);
  const path = url.pathname;
  const params = url.searchParams;

  // Lista normal inclui fontes VouVer renováveis; 5 min reduz chamadas sem
  // deixar os endereços de transmissão desatualizados por muito tempo.
  if (['/api/channels','/api/channel-sources','/api/stream-generation'].includes(path)) return 0;
  if (path === '/api/guide') return 600;
  if (path === '/api/vod-index') return params.has('counts') ? 300 : 7200;
  if (path === '/api/vod-summary') return 300;
  if (path === '/api/vod-identities') return 7200;
  if (path === '/api/ondemand') {
    if (params.has('episodes')) return 300;
    if (params.has('category') || params.has('letter')) {
      const category = params.get('category') || 'movie';
      // Listas que carregam URLs de reprodução expiram mais cedo que metadados.
      return ['movie', 'series'].includes(category) ? 600 : 7200;
    }
    if (params.has('id') || params.has('search') || params.has('season')) return 86400;
  }
  if (path === '/api/vod-extra') return params.has('title') || params.has('id') ? 300 : 7200;
  // Fontes podem conter URLs assinadas/temporárias: 15 min equilibra cache e renovação.
  if (path === '/api/movie-sources') return 900;
  if (path === '/api/channel-sources') return 300;
  if (path === '/api/stream-generation') return params.get('kind') === 'live' ? 30 : 60;
  if (path === '/api/catalog-details') return 3600;
  if (path === '/api/fotmob') return 60;
  if (path === '/api/events') return 30;
  return 0;
}

export async function onRequest(context) {
  const request = context.request;
  if (request.method !== 'GET' || typeof caches === 'undefined' || !caches.default) {
    return context.next();
  }

  const ttl = ttlFor(request);
  if (!ttl) return context.next();

  const keyUrl = new URL(request.url);
  keyUrl.hash = '';
  keyUrl.searchParams.sort();
  const key = new Request(keyUrl.toString(), { method: 'GET' });
  const cache = caches.default;

  try {
    const hit = await cache.match(key);
    if (hit) return hit;
  } catch (error) {
    console.warn('[EDGE CACHE] leitura ignorada:', error?.message || error);
  }

  // Cada requisição executa seu próprio context.next(). A Cache API continua
  // compartilhando respostas já armazenadas entre visitantes no mesmo PoP.
  const response = await context.next();
  if (response.status !== 200 || response.headers.has('Set-Cookie') || /no-store|private/i.test(response.headers.get('Cache-Control') || '')) return response;

  const headers = new Headers(response.headers);
  headers.set('Cache-Control', `public, max-age=${ttl}, s-maxage=${ttl}, stale-while-revalidate=60`);
  headers.delete('Pragma');
  const cacheable = new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });

  try {
    await cache.put(key, cacheable.clone());
  } catch (error) {
    console.warn('[EDGE CACHE] gravação ignorada:', error?.message || error);
  }
  return cacheable;
}
