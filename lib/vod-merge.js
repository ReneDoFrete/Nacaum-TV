export const categories=['movie','series','anime','dorama','kids','novela'];
const kind=x=>x.type==='movie'?'movie':'tv';
const norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const year=x=>String(x.year||String(x.title||'').match(/\((\d{4})\)\s*$/)?.[1]||'');
const base=s=>norm(String(s||'').replace(/(?:\s*\((?:19|20)\d{2}\)\s*)+$/,''));
const poster=x=>String(x.poster_path||'').replace(/^https?:\/\/image\.tmdb\.org\/t\/p\/[^/]+/,'');
const cast=x=>(x.credits?.cast||x.cast||[]).slice(0,5).map(c=>norm(c.name||c)).sort().join('|');
const evidence=(x,y)=>poster(x)&&poster(x)===poster(y)||norm(x.overview).length>80&&norm(x.overview)===norm(y.overview)&&cast(x).length>10&&cast(x)===cast(y);
export function mergeCatalog(original, additions, snapshot=[]){
 const items=[],ids=new Map(),names=new Map();
 const aliases=x=>[x.title,...(x.aliases||[])].filter(Boolean);
 const id=x=>x.tmdbId?kind(x)+':'+x.tmdbId:null;
 const keys=x=>[...new Set(aliases(x).map(a=>kind(x)+':'+base(a)))];
 function index(x){if(id(x))ids.set(id(x),x);for(const k of keys(x)){if(!names.has(k))names.set(k,new Set());names.get(k).add(x);}}
 function find(x){if(id(x)&&ids.has(id(x)))return ids.get(id(x));const matches=new Set();for(const k of keys(x))for(const y of names.get(k)||[]){if(x.tmdbId&&y.tmdbId&&String(x.tmdbId)!==String(y.tmdbId))continue;if(year(x)&&year(y)&&year(x)!==year(y)&&!evidence(x,y))continue;matches.add(y);}return matches.size===1?[...matches][0]:null;}
 function tags(x){return [...new Set([kind(x)==='movie'?'movie':'series',...(x.categories||[]),...(x.category?[x.category]:[])])].filter(c=>categories.includes(c));}
 function put(x,extra=false){let y=find(x);if(y){y.aliases=[...new Set([...aliases(y),...aliases(x)])];y.tmdbId||=x.tmdbId;y.poster_path||=x.poster_path;y.backdrop_path||=x.backdrop_path;y.year||=year(x);if(!y.genres?.length)y.genres=x.genres||[];y.categories=[...new Set([...y.categories,...tags(x)])];if(extra){y.vodExtra=true;if(kind(y)==='tv'&&x.category)y.category=x.category;}index(y);return y;}y={...x,aliases:[...new Set(aliases(x))],categories:tags(x),category:x.category||(kind(x)==='movie'?'movie':'series'),...(extra?{vodExtra:true,vodNew:true}:{})};items.push(y);index(y);return y;}
 for(const x of original)put(x);
 for(const [k,title,tags] of snapshot){const x={type:k==='f'?'movie':'series',title};const y=find(x);if(y){y.categories=[...new Set([...y.categories,...tags.filter(c=>categories.includes(c))])];if(kind(y)==='tv'&&y.category==='series')y.category=tags.find(c=>c!=='series'&&categories.includes(c))||y.category;}}
 for(const x of additions)put(x,true);
 const counts=Object.fromEntries(categories.map(c=>[c,0])),added= {...counts};
 for(const x of items){for(const c of x.categories){counts[c]++;if(x.vodNew)added[c]++;}}
 return {items,counts,added};
}
