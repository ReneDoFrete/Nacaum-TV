AGENDAMENTO INDEPENDENTE DO SITE (Cloudflare Worker)

1. Na Cloudflare Pages, configure a secret EVENTS_CRON_SECRET com uma senha longa aleatoria.
2. Abra CMD dentro desta pasta cron-worker.
3. Execute: npx wrangler secret put EVENTS_CRON_SECRET (crie o Worker primeiro se solicitado).
4. Execute: npx wrangler deploy
5. Confira em Workers & Pages > nacaum-tv-events-cron > Triggers.

O cron de atualização roda a cada 5 minutos. Cada execução atualiza o resumo VOD,
o snapshot de eventos e as identidades do catálogo. Se uma execução falhar,
a próxima tentativa ocorre em até 5 minutos.

No npm start: inicializa snapshot ao subir, agenda meia-noite e revalida a cada 15 min.
OBS: O site Pages nao executa npm start; para producao, publique o Worker cron.

Apple TV: eventos identificados como Apple TV no FotMob aparecem no site;
o atalho abre Apple TV 01. Se o jogo estiver em outro canal numerado,
selecione a fonte correspondente na pagina Ao vivo.
