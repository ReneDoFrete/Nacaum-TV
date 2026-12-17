AGENDAMENTO INDEPENDENTE DO SITE (Cloudflare Worker)

1. Na Cloudflare Pages, configure o secret EVENTS_CRON_SECRET com uma senha longa aleatoria.
2. Abra CMD dentro desta pasta cron-worker.
3. Execute: npx wrangler secret put EVENTS_CRON_SECRET (crie o Worker primeiro se solicitado).
4. Execute: npx wrangler deploy
5. Confira em Workers & Pages > nacaum-tv-events-cron > Triggers.

O Worker possui dois agendamentos independentes:
- Eventos: a cada 15 minutos, para respeitar a atualizacao do FotMob e do monitor de placares.
- Catalogo VOD (resumo e identidades): a cada 2 horas, reduzindo chamadas repetidas ao sincronizador.

O cache HTTP do site e preenchido sob demanda na borda do Cloudflare. Os catalogos e metadados ficam em cache por ate 2 horas; respostas com links de reproducao ou credenciais temporarias usam prazos menores para evitar links vencidos. Presenca online e endpoints de reproducao/proxy nao sao cacheados.

No npm start: inicializa snapshot ao subir, agenda meia-noite e revalida a cada 15 min.
OBS: O site Pages nao executa npm start; para producao, publique o Worker cron.

Apple TV: eventos identificados como Apple TV no FotMob aparecem no site;
o atalho abre Apple TV 01. Se o jogo estiver em outro canal numerado,
selecione a fonte correspondente na pagina Ao vivo.
