# Naçaum TV — Correções de VOD, Saimo e players

## Pacote
Esta é a versão completa do projeto, baseada no ZIP de 11/12/2026 e nas correções anteriores de validação, acrescida dos ajustes descritos abaixo. A pasta `.git` e `cookies.txt` não fazem parte do pacote por segurança.

## Correções principais
- O catálogo Saimo é carregado em `/api/channels?noVod=1` de forma independente do VOD, preservando os canais ao vivo disponíveis quando as credenciais do VouVer forem invalidadas.
- O arquivo `public/saimo-fallback.txt` é utilizado somente caso o endpoint oficial do Saimo esteja indisponível e não haja cache ativo. O endpoint público do Saimo continua sendo a fonte prioritária.
- A lista de canais e servidores é atualizada de modo incremental. Fontes VouVer são removidas imediatamente no próximo status inválido, sem deixar outras fontes fora da lista.
- O player de TV interrompe a origem VouVer inválida, procura outra origem do mesmo canal e, quando não há alternativa, mostra a tela de instabilidade. Na recuperação, restaura as fontes sem cortar reproduções alternativas sadias.
- Ao restaurar os servidores, o player de TV reinicia a busca a partir da primeira fonte somente quando a reprodução estava indisponível.
- O player de filmes/séries detecta clipes com duração inferior a 30 segundos e tenta a fonte seguinte.
- Restaurado o VOD, o seletor de fontes do cinema é recomposto mesmo que outra origem esteja funcionando. Se o player estava indisponível, tenta automaticamente o VOD novamente.
- A página de animes/doramas mostra imediatamente prateleiras locais de destaque e navegação enquanto busca o catálogo completo.
- Os canais do Saimo têm uma atualização periódica independente do status VOD.

## Aplicação
Copie as pastas deste ZIP sobre o projeto do site, preservando os diretórios. Com Git configurado no seu computador:

```bash
git add .
git commit -m "Corrige Saimo, VOD e recuperação automática dos players"
git push origin main
```

Não substitui o processo Python `~/nacaum-streams/vod-sync/vod-server.py` da VPS. Esse serviço já foi modificado separadamente; o ZIP corrige o frontend e as Cloudflare Pages Functions.

## Testes de desenvolvimento
Sintaxe de 33 módulos JavaScript verificada com `node --check`. Roteamento `/api/channels` validado com respostas simuladas para credenciais válidas e inválidas, preservação Saimo e remoção VouVer. A reprodução real em navegadores e streams externos precisa ser conferida após deploy.

## Notas
A reconexão é verificada periodicamente (~60 segundos) e também quando a página volta a ficar ativa. As políticas de autoplay do navegador podem exigir gesto do usuário, mesmo com tentativa alternativa de reprodução sem áudio.
