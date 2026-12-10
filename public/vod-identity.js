(function(g){
const norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const base=s=>norm(String(s||'').replace(/\s*\((?:19|20)\d{2}\)\s*$/,''));
const kind=x=>x.type==='movie'?'movie':'tv';
const poster=x=>String(x.poster_path||'').replace(/^https?:\/\/image\.tmdb\.org\/t\/p\/[^/]+/,'');
const names=x=>[...new Set([x.title,...(x.aliases||[])].filter(Boolean))];
const sources=(...rows)=>Object.fromEntries(['dub','leg'].map(k=>[k,[...new Set(rows.flatMap(x=>x?.[k]||[]))]]));
function same(a,b){if(kind(a)!==kind(b))return false;if(a.tmdbId&&b.tmdbId)return String(a.tmdbId)===String(b.tmdbId);if(!names(a).some(n=>names(b).some(m=>base(n)===base(m))))return false;if(poster(a)&&poster(a)===poster(b))return true;const overview=norm(a.overview);const cast=x=> (x.credits?.cast||x.cast||[]).slice(0,5).map(c=>norm(c.name||c)).sort().join('|');return overview.length>80&&overview===norm(b.overview)&&cast(a).length>10&&cast(a)===cast(b)&&String(a.year||a.release_date||a.first_air_date||'').slice(0,4)===String(b.year||b.release_date||b.first_air_date||'').slice(0,4);}
function merge(a,b){const s=sources(a.sources,b.sources);return {...b,...a,tmdbId:a.tmdbId||b.tmdbId,poster_path:a.poster_path||b.poster_path,year:a.year||b.year,genres:a.genres?.length?a.genres:b.genres,aliases:[...new Set([...names(a),...names(b)])],categories:[...new Set([...(a.categories||[]),...(b.categories||[]),a.category,b.category].filter(Boolean))],sources:s,hasDub:!!s.dub.length||a.hasDub||b.hasDub,hasLeg:!!s.leg.length||a.hasLeg||b.hasLeg};}
function dedupe(rows){const out=[],ids=new Map(),byName=new Map();for(const x of rows){const id=x.tmdbId?kind(x)+':'+x.tmdbId:null;const keys=names(x).map(n=>kind(x)+':'+base(n));let i=id?ids.get(id):undefined;if(i===undefined){const candidates=new Set(keys.flatMap(k=>[...(byName.get(k)||[])]));const matches=[...candidates].filter(j=>same(out[j],x));if(matches.length===1)i=matches[0];}if(i===undefined){i=out.length;out.push(x)}else out[i]=merge(out[i],x);const y=out[i];if(y.tmdbId)ids.set(kind(y)+':'+y.tmdbId,i);for(const n of names(y)){const k=kind(y)+':'+base(n);if(!byName.has(k))byName.set(k,new Set());byName.get(k).add(i);}}return out;}
// Sets are converted explicitly to arrays for candidate lookup.
g.VodIdentity={dedupe,same,merge,names,sources,norm,kind};
})(globalThis);
