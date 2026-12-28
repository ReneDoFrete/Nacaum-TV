// Backend apenas: formato compatível com Cofre.kt / CofreFormato.kt do Android.
const encoder = new TextEncoder();
const origins = { canais: 'https://mix-canais.pages.dev', filmes: 'https://mix-filmes.pages.dev' };
function secret(env, kind, type) {
  // Permite chaves distintas por catálogo, com fallback para as chaves comuns.
  const name = `SAIMO_${kind.toUpperCase()}_${type}_KEY`;
  const value = String(env?.[name] || env?.[`SAIMO_${type}_KEY`] || '').trim();
  if (!/^[a-f0-9]{64}$/i.test(value)) throw new Error(`Configure ${name} ou SAIMO_${type}_KEY (hex, 32 bytes)`);
  return Uint8Array.from(value.match(/../g), x => parseInt(x, 16));
}
export async function fetchSaimo(kind, path, env, options = {}) {
  if (!Object.hasOwn(origins, kind)) throw new Error('Catálogo inválido');
  // 1. Caminho lógico: ignora query de versão e decodifica %23 para #, como OkHttp.
  const logical = decodeURIComponent(path.split('?')[0]);
  if (!logical || logical.startsWith('/') || logical.split('/').some(x => x === '..' || x === '.')) throw new Error('Caminho inválido');
  const aad = encoder.encode(logical);
  // 2. HMAC-SHA256 do caminho, primeiros 16 bytes em hexadecimal.
  const hmac = await crypto.subtle.importKey('raw', secret(env, kind, 'HMAC'), {name:'HMAC',hash:'SHA-256'}, false, ['sign']);
  const hash = new Uint8Array(await crypto.subtle.sign('HMAC', hmac, aad));
  const opaque = Array.from(hash.slice(0,16), x => x.toString(16).padStart(2,'0')).join('');
  // 3. Baixa apenas o arquivo cifrado; mantém as opções de cache e timeout existentes.
  const response = await fetch(`${origins[kind]}/c/${opaque}`, options);
  if (!response.ok) throw new Error(`Saimo ${kind}/${logical}: HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  // 4. SX1\0 + nonce de 12 bytes + ciphertext + tag GCM de 16 bytes.
  if (bytes.length < 32 || bytes[0] !== 83 || bytes[1] !== 88 || bytes[2] !== 49 || bytes[3] !== 0) throw new Error(`Saimo ${kind}/${logical}: marca SX1 inválida`);
  const aes = await crypto.subtle.importKey('raw', secret(env, kind, 'AES'), 'AES-GCM', false, ['decrypt']);
  let plain;
  try {
    plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(4,16),additionalData:aad,tagLength:128}, aes, bytes.slice(16));
  } catch { throw new Error(`Saimo ${kind}/${logical}: autenticação AES-GCM falhou; confira as chaves do catálogo`); }
  // 5. Descompacta gzip quando presente e entrega uma Response de texto aos parsers antigos.
  const p = new Uint8Array(plain);
  const body = p[0] === 31 && p[1] === 139 ? new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip')) : plain;
  return new Response(body, {headers:{'content-type':logical.endsWith('.json')?'application/json; charset=utf-8':'text/plain; charset=utf-8'}});
}
