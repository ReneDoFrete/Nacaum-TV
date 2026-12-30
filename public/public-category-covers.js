(()=>{
 const base={"version":"original-counts-v4:cc38c26a4fec9553be0edb4fcb04b9003e65dc658192a10b3161bed1b834b468","counts":{"movie":29611,"series":13100,"kids":2989,"anime":1954,"dorama":1300,"novela":592},"added":{"movie":0,"series":0,"anime":0,"dorama":0,"kids":0,"novela":0},"covers":{"movie":["/wMaBBxGaPlxvmSebHOzuSaMbO00.jpg","/fUEv9INjh1HEdbD9BAExioSO65a.jpg","/6WOWnBdR3I9gNhxbfStuUgpIv4O.jpg","/yiY4nI6HPAqnpGt5cPmszC6pTR7.jpg"],"series":["/zvek4B5QAjZorbRVXz34rK9PhtK.jpg","/rZsWeJzJbsb14IjNgTeBP3FEmvx.jpg","/k85CRo3kUuRavFPZX1VuUUvQaaD.jpg","/pOLUJiKWSmq4PUmcd1QxDNbS6Me.jpg"],"anime":["/21EIQjnnye94SjoIWrdilhcbKmL.jpg","/bejTIXbuF01Hp5KcKGAvh9woOdD.jpg","/lMPLkktsjYmSM1LdtBecxi5m3jD.jpg","/sLjm1n06TuQnwT0XJp9YcvIMq44.jpg"],"dorama":["/nexRfQ5Blp0TJ3CjQWEAMK0ko4P.jpg","/yUdCm0T0Ot6gbf6ti2hnD6oCAPC.jpg","/3Op0AfmFB32friSOlmKChPsImZu.jpg","/2SBZY5MHUVtypBAnDV4Lj5ErCKg.jpg"],"kids":["/zQF84E6xXSPur1gEbyKJ2P1BECp.jpg","/n1oFUoYmj4JuJl5T417VQnZNCgB.jpg","/yvNjHSpg6uhwmrMXdJczMRsBKQn.jpg","/bsyBBR0B5N4qI6zlHfydukzlNi9.jpg"],"novela":["/pOLUJiKWSmq4PUmcd1QxDNbS6Me.jpg","/6M92hXiFXWRerovw4dRZBOMhY7Z.jpg","/dpENsjYw8JaViyj9BOFdCuvK6EP.jpg","/6PRMRP01jpnC7HcyA1Yj93GRE6a.jpg"]}};
 const fmt=n=>Math.round(n).toLocaleString('pt-BR')+' títulos';
 const values={...base.counts}, animations=new Map();
 function show(data,animate){
  for(const card of document.querySelectorAll('.category-tile[data-category]')){
   const c=card.dataset.category, el=card.querySelector('[data-count]'), target=Number(data.counts?.[c]);
   if(el&&Number.isFinite(target)){
    const start=values[c]??target;cancelAnimationFrame(animations.get(c));
    if(!animate||start===target||matchMedia('(prefers-reduced-motion: reduce)').matches){values[c]=target;el.textContent=fmt(target)}else{
     const t=performance.now();const frame=now=>{const p=Math.min(1,(now-t)/650);values[c]=start+(target-start)*(1-(1-p)**3);el.textContent=fmt(values[c]);if(p<1)animations.set(c,requestAnimationFrame(frame));};animations.set(c,requestAnimationFrame(frame));
    }
   }
   if(!card.querySelector('.category-cover-strip')&&data.covers?.[c]?.length){const strip=document.createElement('span');strip.className='category-cover-strip';strip.setAttribute('aria-hidden','true');for(const path of data.covers[c]){if(!path.startsWith('/'))continue;const img=document.createElement('img');img.src='https://image.tmdb.org/t/p/w342'+path;img.alt='';img.decoding='async';strip.append(img)}card.prepend(strip)}
  }
 }
 show(base,false);
 let revision=0, allowed=false;
 async function refresh(){if(!allowed)return;const n=++revision;try{const r=await fetch('/api/vod-summary',{cache:'no-store'});if(r.ok){const data=await r.json();if(allowed&&n===revision)show(data,true)}}catch{}}
 window.addEventListener('nacaum-vod-status',e=>{allowed=e.detail?.valid===true;revision++;if(!allowed)show(base,false);else void refresh();});
 allowed=window.nacaumVodValid===true;refresh();setInterval(()=>{if(!document.hidden)refresh()},60000);
})();
