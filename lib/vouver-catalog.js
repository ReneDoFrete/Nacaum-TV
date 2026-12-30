const norm = s => String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\+/g,' plus ').replace(/[^a-z0-9]+/g,' ').trim().replace(/\b0+(\d+)\b/g,'$1');
const clean = s => s.replace(/\[(?:FHD|HD|SD|4K|UHD|H26[45]|HEVC|1080P|720P)\]/gi,'').trim();
export function category(group){
 const g=norm(group.replace(/^Canais\s*\|\s*/i,''));
 if (/^(globo|record|sbt|band\b|abertos|religiosos)/.test(g)) return 'TV Aberta';
 if (/^(filmes|hbo|telecine)/.test(g)) return 'Filmes e Séries';
 if (/24h|24 horas/.test(g)) return '24 Horas';
 if (/infantis/.test(g)) return 'Infantil';
 if (/documentarios/.test(g)) return 'Documentários';
 if (/noticias/.test(g)) return 'Notícias';
 if (/art music/.test(g)) return 'Músicas';
 if (/^(premiere|jogos do dia|eventos de hoje|disney|amazon|paramount|apple|dazn|copinhas)/.test(g)) return 'PPV';
 if (/esportes|espn|sportv|sportynet|goat|nba|formula|mls|jogos eventos/.test(g)) return 'Esportes';
 return 'Variedades';
}
export function parseEntry(meta,line,credentials){
 const attr=k=>meta.match(new RegExp(k+'="([^"]*)"','i'))?.[1]||'';
 const group=attr('group-title'); if(!/^Canais\s*\|/i.test(group))return null;
 let u;try{u=new URL(line)}catch{return null}
 const m=u.pathname.match(/^\/(?:live\/)?(\d+)\/(\d+)\/(\d+)(?:\.m3u8|\.ts)?$/);if(!m||m[1]!==String(credentials.USER_IPTV)||m[2]!==String(credentials.PASS_IPTV))return null;
 const raw=attr('tvg-name');const name=clean(raw);if(!name)return null;
 const event=/jogos do dia|eventos de hoje/i.test(group);
 return {id:m[3],name,category:category(group),logo:attr('tvg-logo'),event,source:{url:`http://crm1.cc/live/${m[1]}/${m[2]}/${m[3]}.m3u8?vouver_player=VouVer%20Player`,name:'VouVer',quality:(raw.match(/\[(?:FHD|HD|SD|4K|UHD|H26[45])\]/gi)||[]).map(x=>x.slice(1,-1)).join(' '),referer:'',userAgent:'',key:''}};
}
export function mergeVouVer(base,entries){
 const result=structuredClone(base.filter(c=>norm(c.name)!=='globo')), names=new Map(result.map(c=>[norm(clean(c.name)),c])), ids=new Set(result.map(c=>c.id)), events=new Map();
 for(const e of entries){const k=norm(e.name);if(k==='globo')continue;let c=e.event?events.get(e.id):names.get(k);if(!c){let id='vouver-'+e.id; if(ids.has(id))continue;ids.add(id);c={id,name:e.name,category:e.category,logo:e.logo,sources:[]};result.push(c);if(e.event)events.set(e.id,c);else names.set(k,c);}if(!c.sources.some(s=>s.url===e.source.url))c.sources.push(e.source);}
 return result;
}
export async function loadVouVer(base,env,{strict=false}={}){try{if(!env?.VOUVER_TOKEN||!env?.VOUVER_SYNC_URL)throw Error('Sync não configurado');const r=await fetch(env.VOUVER_SYNC_URL,{headers:{Authorization:`Bearer ${env.VOUVER_TOKEN}`},signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Catálogo HTTP '+r.status);if(r.headers.get('X-VOD-Valid')==='false')throw Error('Catálogo ainda não sincronizado');const entries=await r.json();if(!Array.isArray(entries))throw Error('Catálogo inválido');return mergeVouVer(base,entries);}catch(e){if(strict)throw e;return base;}}
