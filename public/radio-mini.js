(()=>{
function setup(){
 const top=document.querySelector('.topbar'),brand=top?.querySelector('.brand');if(!brand)return;
 const mini=document.createElement('div');mini.className='radio-mini';mini.hidden=true;
 mini.innerHTML='<a href="/radios.html" class="radio-mini-link"><span class="radio-eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span class="radio-mini-name"></span></a><button type="button" aria-label="Parar rádio" title="Parar rádio">■</button>';
 brand.after(mini);
 const api=()=>{try{return window.parent.NacaumRadio||window.NacaumRadio}catch{return window.NacaumRadio}};
 function stopForVideo(e){if(e.target instanceof HTMLVideoElement && !e.target.paused){api()?.current() && api().stop();refresh()}}
 document.addEventListener("playing",stopForVideo,true);
 function refresh(){const a=api(),r=a?.current();mini.hidden=!r;top.classList.toggle('radio-playing',!!r);if(r){mini.querySelector('.radio-mini-name').textContent=r.name;mini.title=r.name+' · '+a.status();mini.classList.toggle('is-playing',a.status()==='Ao vivo')}}
 mini.querySelector('button').onclick=()=>{api()?.stop();refresh()};
 window.addEventListener('nacaum-radio-update',refresh);refresh();setInterval(refresh,1000);
}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();
})();
