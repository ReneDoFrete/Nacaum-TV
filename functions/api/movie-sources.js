import {loadFichas} from '../../lib/saimo-fichas.js';
import { loadBases, expandSources } from '../../lib/saimo-bases.js';
import { fetchSaimo } from '../../lib/saimo-cofre.js';
import {readIndex,groupRows} from '../../lib/vod-identities.js';


// Converte identificadores compactos do catálogo em URLs reproduzíveis.



export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const letter = String(url.searchParams.get('letter') || '').toUpperCase();

  if (!/^(?:[A-Z]|#)$/.test(letter)) {
    return Response.json(
      { error: 'Inicial inválida' },
      { status: 400 }
    );
  }

  try {
    const bases = await loadBases('filmes', env);
    const file = letter === '#' ? '%23' : letter;
    

    const response = await fetchSaimo('filmes', `filmes-${file}.txt`, env, {
      signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
      throw new Error(`Fonte HTTP ${response.status}`);
    }

    const lines = (await response.text()).split(/\r?\n/);
    const result = [];

    for (const line of lines) {
      const [title, ...fields] = line.split('\t');

      if (!title?.trim()) continue;

      const entry = {
        title: title.trim(),
        dub: [],
        leg: []
      };

      for (const field of fields) {
        const match = field.match(/^\s*(dub|leg)=(.*)$/i);

        if (!match) continue;

        entry[match[1].toLowerCase()] = expandSources(match[2], bases);
      }

      result.push(entry);
    }

    const [items,fichas]=await Promise.all([readIndex(env,request).catch(()=>[]),loadFichas(env)]);
    if(letter==='V'){
      result.unshift({
        title:'Vingadores: Doomsday',
        tmdbId:1003596,
        aliases:['Avengers: Doomsday'],
        dub:['https://edge1-madrid-sprintcdn.r66nv9ed.com/hls2/05/12719/fs7wtwrrkzdy_x/master.m3u8?t=fjvA0r9F2CJf9W1FF7F9e2YKCuo9FoqCMFgNtQF_X6Y&s=1797467276&e=10800&f=63595052&srv=1075&asn=&sp=5500&p=0', 'https://specified-farming-incorporated-limits.trycloudflare.com/filmes/filmedub.mp4'],
        leg:['https://specified-farming-incorporated-limits.trycloudflare.com/filmes/filme.mp4']
      });
    }
    const grouped=groupRows(result,items,fichas);
    return Response.json(grouped, {
      headers: {
        'Cache-Control': 'public, max-age=7200'
      }
    });

  } catch (error) {
    console.error('[MOVIE SOURCES]', error);

    return Response.json(
      { error: 'Falha ao consultar fontes de filmes' },
      { status: 502 }
    );
  }
}
