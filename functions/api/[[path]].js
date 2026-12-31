import {getChannels,refreshChannels} from '../../lib/channel-snapshot.js';
export async function onRequest(context) {
  const urlObj = new URL(context.request.url);
  
  // Rota: /api/channels
  if (urlObj.pathname.endsWith('/channels')) {
    try {
      if(context.request.method==='POST'){
        if(!context.env.EVENTS_CRON_SECRET||context.request.headers.get('Authorization')!==`Bearer ${context.env.EVENTS_CRON_SECRET}`)return new Response('Unauthorized',{status:401});
        return Response.json(await refreshChannels(context.env,context.request));
      }
      const {channels,partial}=await getChannels(context.env,context.request,urlObj.searchParams.get('noVod')==='1');
      return Response.json(channels,{headers:{'Cache-Control':'no-store','X-Catalog-Partial':partial?'1':'0'}});
    }catch(e){console.warn('[channels]',e.message);return Response.json({error:'Catálogo temporariamente indisponível'},{status:503});}
  }

  // Rota: /api/proxy
  if ((urlObj.pathname.endsWith('/proxy') || urlObj.pathname.endsWith('/proxy2'))) {
    const proxyRoute = urlObj.pathname.endsWith('/proxy2') ? '/api/proxy2' : '/api/proxy';
    const targetUrl = urlObj.searchParams.get('url');
    const referer = urlObj.searchParams.get('referer');
    const ua = urlObj.searchParams.get('ua');

    if (!targetUrl) return new Response('URL ausente', { status: 400 });

    const headers = new Headers({
      'Accept': '*/*',
      'User-Agent': ua || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    });
    const range = context.request.headers.get('Range');
    if (range) headers.set('Range', range);
    if (referer) {
      headers.set('Referer', referer);
      try { headers.set('Origin', new URL(referer).origin); } catch {}
    }

    try {
      const response = await fetch(targetUrl, { headers, redirect: 'follow' });
      if (!response.ok) return new Response(`Erro ${response.status}`, { status: response.status });

      const finalUrl = response.url || targetUrl;
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      const resHeaders = new Headers({
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
        'Content-Type': contentType || (new URL(finalUrl).pathname.toLowerCase().endsWith('.mp4') ? 'video/mp4' : 'application/octet-stream')
      });
      for (const key of ['Content-Length', 'Content-Range', 'Accept-Ranges', 'ETag', 'Last-Modified']) {
        const value = response.headers.get(key);
        if (value) resHeaders.set(key, value);
      }

      if (finalUrl.includes('.m3u8') || contentType.includes('mpegurl')) {
        const text = await response.text();
        const baseUrl = new URL(finalUrl);

        const rewritten = text.split(/\r?\n/).map(line => {
          const trimmed = line.trim();
          if (!trimmed) return line;
          if (trimmed.startsWith('#')) {
            return line.replace(/URI="([^"]+)"/g, (_m, uri) => {
              const abs = new URL(uri, baseUrl).href;
              const p = new URLSearchParams({ url: abs });
              if (referer) p.set('referer', referer);
              if (ua) p.set('ua', ua);
              return `URI="${proxyRoute}?${p.toString()}"`;
            });
          }
          const abs = new URL(trimmed, baseUrl).href;
          const p = new URLSearchParams({ url: abs });
          if (referer) p.set('referer', referer);
          if (ua) p.set('ua', ua);
          return `${proxyRoute}?${p.toString()}`;
        }).join('\n');

        resHeaders.set('Content-Type', 'application/vnd.apple.mpegurl');
        return new Response(rewritten, { headers: resHeaders });
      }

      if (urlObj.searchParams.get('download') === '1' && (contentType.includes('video/mp4') || new URL(finalUrl).pathname.toLowerCase().endsWith('.mp4'))) resHeaders.set('Content-Disposition', 'attachment; filename="video.mp4"');
      // Faz stream direto do vídeo sem carregar tudo na RAM antes
      return new Response(response.body, { status: response.status, headers: resHeaders });
    } catch (e) {
      return new Response('Erro no proxy', { status: 502 });
    }
  }

  return new Response('Not Found', { status: 404 });
}