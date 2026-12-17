# Otimização de requisições — Naçaum TV

## Alterações aplicadas

- Presença online: heartbeat passou de 25 s para 60 s; a janela de presença no backend passou de 75 s para 150 s para manter a contagem coerente.
- Saúde do VOD ao vivo e On Demand: verificações passaram de 60 s para 180 s, sem executar os intervalos enquanto a aba está oculta. Foi adicionado um bloqueio de 150 s para evitar chamadas duplicadas ao voltar para a aba.
- Lista adicional de canais: atualização periódica passou de 60 s para 180 s.
- Resumo das categorias: atualização no navegador passou de 60 s para 300 s; a resposta GET passou a permitir cache público por 300 s com stale-while-revalidate de 60 s.
- Guia de programação: removido `cache: no-store` no navegador; a função já devolve `Cache-Control: public, max-age=300`.
- Catálogo de filmes: removida a consulta automática de metadados para até 24 cards a cada renderização. O card usa os dados já presentes no índice local; os detalhes completos continuam sendo consultados quando o usuário abre um título.
- Posters ausentes: resultados da hidratação são guardados no localStorage por até 7 dias (incluindo buscas concluídas sem poster), com limite de 2.500 entradas. Erros transitórios continuam podendo ser tentados novamente.

## Observações

- As chamadas de mídia do player (`/api/proxy` e `/api/proxy2`) não foram limitadas artificialmente: isso poderia interromper vídeo, HLS ou busca por faixa.
- O contador online pode demorar até 150 s para remover um visitante que fechou a página abruptamente.
- O cache do resumo pode exibir números até 5 minutos defasados.
- O arquivo de logs fornecido mostrou 106 chamadas a `/api/proxy` em aproximadamente 15 minutos; nenhuma chamada a `/api/proxy2` apareceu nesse recorte.
