// Endpoint reservado para a integração Efí.
// Não exponha Client_Secret nem certificado P12 no navegador ou no repositório.
// A implementação real depende da modalidade escolhida (QR estático sem valor
// ou cobrança dinâmica com valor definido) e das credenciais/certificado Efí.
export async function onRequestGet() {
  return new Response(JSON.stringify({
    configured: false,
    message: 'A integração Pix Efí ainda não foi configurada.'
  }), {
    status: 503,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store'
    }
  });
}
