# Catálogos Saimo cifrados

No Cloudflare Pages, abra Settings > Variables and Secrets e crie dois secrets de produção (e preview, se necessário): `SAIMO_AES_KEY` e `SAIMO_HMAC_KEY`, ambos com os respectivos valores HEX de 64 caracteres. Não coloque valores no repositório. Faça novo deploy.

O módulo `lib/saimo-cofre.js` calcula HMAC-SHA256 do caminho lógico UTF-8, usa os primeiros 16 bytes em hex, baixa `/c/<hash>`, valida SX1, autentica e decifra AES-256-GCM com nonce de 12 bytes e AAD igual ao caminho, e descompacta gzip. Query strings não entram no HMAC; `%23` vira `#`. Os parsers, caches e backups existentes permanecem.

Se os servidores tiverem chaves diferentes, configure `SAIMO_CANAIS_AES_KEY`, `SAIMO_CANAIS_HMAC_KEY`, `SAIMO_FILMES_AES_KEY`, `SAIMO_FILMES_HMAC_KEY` conforme necessário; elas têm prioridade sobre as comuns. A chave mestra não é usada, pois as chaves finais são fornecidas diretamente. Para Express local, use as mesmas variáveis de ambiente.

Validação local: hashes de catalogo.txt e filmes-B.txt conferem com os exemplos; teste sintético de AES-GCM e gzip aprovado. Não foi realizado deploy nem teste de disponibilidade dos arquivos remotos.
