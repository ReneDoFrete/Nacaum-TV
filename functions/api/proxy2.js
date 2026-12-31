const REDIRECTS = new Set([301, 302, 303, 307, 308]);

export async function onRequest(context) {
    const { request, env } = context;

    if (!['GET', 'HEAD'].includes(request.method)) {
        return new Response('Método não permitido', {
            status: 405
        });
    }

    if (!env.WARP_PROXY_URL || !env.WARP_PROXY_TOKEN) {
        return new Response('Proxy não configurado', {
            status: 503
        });
    }

    const incoming = new URL(request.url);

    let target;

    try {
        target = new URL(incoming.searchParams.get('url'));

        if (!['http:', 'https:'].includes(target.protocol)) {
            throw new Error('Protocolo inválido');
        }
    } catch {
        return new Response('URL inválida', {
            status: 400
        });
    }

    const headers = new Headers({
        'X-Proxy-Token': env.WARP_PROXY_TOKEN
    });

    for (const name of ['range', 'if-range']) {
        const value = request.headers.get(name);

        if (value) {
            headers.set(name, value);
        }
    }

    function proxyUrl(value, base) {
        const resolved = new URL(value, base);

        if (!['http:', 'https:'].includes(resolved.protocol)) {
            return value;
        }

        const output = new URL('/api/proxy2', incoming.origin);

        output.searchParams.set('url', resolved.href);

        return output.href;
    }

    try {
        let response;

        const redirects = [];

        for (let i = 0; i <= 10; i++) {
            const upstreamUrl = new URL(env.WARP_PROXY_URL);

            upstreamUrl.searchParams.set('url', target.href);

            response = await fetch(upstreamUrl.href, {
                method: request.method,
                headers,
                redirect: 'manual',
                cache: 'no-store'
            });

            if (!REDIRECTS.has(response.status)) {
                break;
            }

            const location = response.headers.get('location');

            if (!location || i === 10) {
                await response.body?.cancel();

                return new Response('Redirecionamento inválido', {
                    status: 502
                });
            }

            await response.body?.cancel();

            const next = new URL(location, target);

            redirects.push({
                origem: target.hostname,
                destino: next.hostname,
                status: response.status
            });

            target = next;

            if (!['http:', 'https:'].includes(target.protocol)) {
                return new Response('Protocolo não permitido', {
                    status: 400
                });
            }
        }

        const outputHeaders = new Headers();

        for (const name of [
            'content-type',
            'content-length',
            'content-range',
            'accept-ranges',
            'content-encoding',
            'etag',
            'last-modified',
            'cache-control'
        ]) {
            const value = response.headers.get(name);

            if (value !== null) {
                outputHeaders.set(name, value);
            }
        }

        outputHeaders.set(
            'Access-Control-Allow-Origin',
            '*'
        );

        outputHeaders.set(
            'Access-Control-Expose-Headers',
            'Content-Length, Content-Range, Accept-Ranges'
        );

        const contentType = (
            response.headers.get('content-type') || ''
        ).toLowerCase();

        const isHLS =
            target.pathname.toLowerCase().endsWith('.m3u8') ||
            contentType.includes('mpegurl');

        // ==============================================
        // PLAYLIST HLS
        // ==============================================

        if (
            isHLS &&
            response.status === 200 &&
            request.method === 'GET'
        ) {
            const playlist = await response.text();

            if (!playlist.trimStart().startsWith('#EXTM3U')) {
                return new Response('Playlist HLS inválida', {
                    status: 502
                });
            }

            // Diagnóstico sem expor tokens ou credenciais.

            const sequence = playlist.match(
                /^#EXT-X-MEDIA-SEQUENCE:\s*(\d+)/m
            );

            const segmentHosts = new Set();

            for (const line of playlist.split(/\r?\n/)) {
                const value = line.trim();

                if (!value || value.startsWith('#')) {
                    continue;
                }

                try {
                    segmentHosts.add(
                        new URL(value, target).hostname
                    );
                } catch {}
            }

            console.log('[HLS PLAYLIST]', JSON.stringify({
                horario: new Date().toISOString(),
                servidor: target.hostname,
                sequencia: sequence ? Number(sequence[1]) : null,
                servidoresSegmentos: [...segmentHosts],
                redirects
            }));

            // Reescrever URLs da playlist.

            const rewritten = playlist
                .split(/\r?\n/)
                .map(line => {
                    const value = line.trim();

                    if (!value) {
                        return line;
                    }

                    if (!value.startsWith('#')) {
                        return proxyUrl(value, target);
                    }

                    return line.replace(
                        /URI="([^"]+)"/g,
                        (match, uri) => {
                            return `URI="${proxyUrl(uri, target)}"`;
                        }
                    );
                })
                .join('\n');

            for (const name of [
                'content-length',
                'content-encoding',
                'content-range',
                'etag',
                'last-modified'
            ]) {
                outputHeaders.delete(name);
            }

            outputHeaders.set(
                'Content-Type',
                'application/vnd.apple.mpegurl'
            );

            outputHeaders.set(
                'Cache-Control',
                'no-store, no-cache, must-revalidate'
            );

            return new Response(rewritten, {
                status: 200,
                headers: outputHeaders
            });
        }

        // ==============================================
        // MP4, TS E DEMAIS CONTEÚDOS
        // ==============================================

        if (
            target.pathname.toLowerCase().endsWith('.ts') &&
            response.ok
        ) {
            outputHeaders.set(
                'Cache-Control',
                'no-store'
            );
        }

        if (incoming.searchParams.get('download') === '1' && (contentType.includes('video/mp4') || target.pathname.toLowerCase().endsWith('.mp4'))) outputHeaders.set('Content-Disposition', 'attachment; filename="video.mp4"');

        return new Response(
            request.method === 'HEAD' ? null : response.body,
            {
                status: response.status,
                headers: outputHeaders
            }
        );

    } catch (error) {
        console.error('Proxy2:', error.message);

        return new Response(
            'Erro de comunicação com a Azure',
            { status: 502 }
        );
    }
}