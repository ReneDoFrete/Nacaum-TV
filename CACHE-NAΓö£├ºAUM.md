# Cache centralizado do Naçaum TV

O arquivo `functions/_middleware.js` aplica cache na borda do Cloudflare para respostas GET publicas. O cache e compartilhado por visitantes atendidos pelo mesmo ponto de presenca do Cloudflare e tambem permite que o navegador reutilize respostas enquanto o `max-age` estiver valido.

## Prazos principais

- Indice VOD, identidades e catalogos de categorias sem URLs temporarias: ate 2 horas.
- Canais sem fontes VouVer (`noVod=1`): ate 2 horas.
- Canais com fontes VouVer: 1 minuto, para nao manter fontes renovaveis por muito tempo.
- Guia de programacao: 10 minutos.
- Listas de filmes/series e fontes de filmes: 10 minutos, pois podem conter URLs de reproducao temporarias.
- Detalhes TMDB: 24 horas.
- Fontes individuais, status VOD e eventos: de 30 segundos a 5 minutos.

## O que nao e cacheado

- `/api/online`: o contador continua enviando heartbeat normalmente.
- `/api/proxy`, `/api/proxy2` e `/api/vod-stream`: streams nunca devem ser congelados no cache.
- POSTs de atualizacao do cron, saude de fontes e dados individuais nao publicos.

## Atualizacao automatica

O Worker em `cron-worker/` executa o snapshot de eventos a cada 15 minutos e atualiza resumo/identidades do VOD a cada 2 horas. O cache de cada resposta expira conforme o prazo acima; a primeira consulta depois da expiracao recalcula e grava uma nova resposta na borda.

Nao e necessario criar binding KV nem alterar o D1: o cache usa a Cache API nativa do Cloudflare. O D1 existente continua guardando os dados persistentes ja utilizados pelo projeto.
