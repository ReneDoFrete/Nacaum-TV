/* Local DVR: only clear MPEG-TS HLS segments, no extra origin requests. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const live = $('video'), wrap = live.parentElement;
  const MAX = 3600, CAP = 2 * 1024 ** 3;
  let mp4 = null;
  let session, replay, serial = 0, busy = false, seekGeneration=0, dragging=false;
  let diagnostics = {}, automatic=false, stallAt=0, lastLivePosition=0, previewTimer;
  const panel = document.createElement('section');
  panel.id = 'dvrPanel'; panel.hidden = true;
  panel.innerHTML = `<div class="dvr-line"><span id="dvrHistory">Histórico local</span><input id="dvrSeek" type="range" min="0" max="0" step="1" value="0" aria-label="Retroceder transmissão"><button id="dvrLive" type="button">● Ao vivo</button><button id="dvrClip" type="button">↓ Baixar trecho</button></div><small id="dvrNote" aria-live="polite"></small>`;
  $("liveControls").prepend(panel);
  const liveButton=panel.querySelector('#dvrLive'), clipButton=panel.querySelector('#dvrClip');
  liveButton.innerHTML='<span class="dvr-dot" aria-hidden="true"></span> Ao vivo'; liveButton.className='live-icon'; liveButton.title='Voltar ao vivo';
  clipButton.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg>';clipButton.className='live-icon';clipButton.title='Baixar trecho';clipButton.setAttribute('aria-label','Baixar trecho');
  $('liveControls').insertBefore(liveButton,$('liveControls').querySelector('.live-spacer'));liveButton.after(clipButton);clipButton.hidden=false;clipButton.disabled=true;
  const dialog = document.createElement('dialog');
  dialog.id = 'dvrEditor';
  dialog.innerHTML = `<header><strong>Recortar transmissão</strong><button id="dvrClose" type="button" aria-label="Fechar">✕</button></header><video id="dvrPreview" controls playsinline></video><div id="dvrTrack"><div id="dvrSelection"></div></div><label>Início <output id="dvrStartLabel"></output><input id="dvrStart" type="range" step="1"></label><label>Fim <output id="dvrEndLabel"></output><input id="dvrEnd" type="range" step="1"></label><p id="dvrInfo"></p><div class="dvr-line"><button id="dvrSave" type="button">Baixar vídeo</button></div><small>O corte é ajustado aos segmentos disponíveis. Use somente conteúdo cuja gravação e compartilhamento sejam autorizados.</small>`;
  document.body.append(dialog);
  const fmt = n => { n=Math.max(0,Math.floor(n)); return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':'); };
  const note = t => { $('dvrNote').textContent=t; };
  const request = r => new Promise((ok,fail)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);});
  function open(name) { return new Promise((ok,fail)=>{ const r=indexedDB.open(name,1); r.onupgradeneeded=()=>r.result.createObjectStore('segments');r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error); }); }
  async function tx(s, mode, fn) { const db=await s.db; return new Promise((ok,fail)=>{const t=db.transaction('segments',mode);let result;try{const r=fn(t.objectStore('segments'));if(r)r.onsuccess=()=>result=r.result;}catch(e){fail(e);return;}t.oncomplete=()=>ok(result);t.onerror=()=>fail(t.error);t.onabort=()=>fail(t.error);}); }
  const crmHost = () => $('crmPlayerHost');
  const liveMedia = () => crmHost()?.querySelector('video') || live;
  function closeReplay() { automatic=false; stallAt=0; document.body.classList.remove('dvr-behind');$('dvrLive').classList.remove('behind');seekGeneration++; if(!replay)return; const r=replay;replay=null;r.hls?.destroy();r.video.remove();live.style.visibility='';if(r.host)r.host.style.visibility='';const media=liveMedia();media.muted=r.video.muted;media.volume=r.video.volume;live.muted=r.video.muted;live.volume=r.video.volume;if(r.host){try{const p=window.jwplayer(r.host.id);p.setVolume(Math.round(r.video.volume*100));p.setMute(r.video.muted);}catch{}} }
  let previewHls, previewEnd=0, edit;
  function closeEditor(){ clearTimeout(previewTimer); if(previewHls){previewHls.destroy();previewHls=null;} $('dvrPreview').removeAttribute('src');$('dvrPreview').load();edit=null;if(dialog.open)dialog.close(); }
  function reset(){mp4=null;dragging=false;liveButton.hidden=false;clipButton.title="Baixar trecho";clipButton.setAttribute("aria-label","Baixar trecho");$("dvrSeek").setAttribute("aria-label","Retroceder transmissão");closeEditor();closeReplay();const old=session;session=null;panel.hidden=true;clipButton.disabled=true;if(old){old.closed=true;old.queue.finally(async()=>{try{(await old.db).close();indexedDB.deleteDatabase(old.name);}catch{}});}}
  function start(hls,key){if(session?.key===key&&!session.closed){panel.hidden=false;return;}reset();if(!window.indexedDB)return;const name='nacaum-dvr-'+Date.now()+'-'+Math.random().toString(36).slice(2);const s={key,name,db:open(name),queue:Promise.resolve(),rows:[],bytes:0,end:0,closed:false,seen:new Set(),cap:CAP};session=s;diagnostics={received:0,saved:0,rejected:0,last:null};panel.hidden=false;$('dvrSeek').step=1;$('dvrSeek').max=0;$('dvrSeek').value=0;$('dvrSeek').disabled=true;$('dvrClip').disabled=true;$('dvrClip').hidden=false;$('dvrLive').hidden=false;$('dvrHistory').innerHTML='<span class="dvr-dot"></span> Ao vivo';note('Acumulando histórico local…');s.db.catch(()=>{if(session===s)note('Armazenamento local indisponível.');});navigator.storage?.estimate?.().then(e=>{if(e.quota)s.cap=Math.min(CAP,Math.max(0,(e.quota-(e.usage||0))*.65));}).catch(()=>{});
    s.capture=(f,p)=>{if(session!==s||s.closed)return;diagnostics.received++;diagnostics.last={type:f?.type,sn:f?.sn,duration:f?.duration,bytes:p?.byteLength};if(!f||f.type!=='main'||!Number.isFinite(Number(f.sn))||f.sn==='initSegment'||!p||!f.duration||f.duration>60){diagnostics.rejected++;return;}
      const a=new Uint8Array(p);if(f.decryptdata?.encrypted||f.decryptdata?.method&&f.decryptdata.method!=='NONE'||a[0]!==0x47||a.length<188||a[188]!==0x47){diagnostics.rejected++;if(!s.rows.length)note('Histórico indisponível para este formato de transmissão.');return;}
      const key=(f.url||'')+':'+f.cc+':'+f.sn;if(s.seen.has(key))return;s.seen.add(key);const row={id:++serial,key,sn:Number(f.sn),cc:f.cc,level:f.level,duration:f.duration,bytes:a.byteLength};
      const blob=new Blob([a]);
      s.queue=s.queue.then(async()=>{if(s.closed)return;const last=s.rows.at(-1);row.discontinuity=!!last&&(row.sn!==last.sn+1||row.cc!==last.cc||row.level!==last.level);row.start=s.end;row.end=row.start+row.duration;
        while(s.rows.length&&(row.end-s.rows[0].start>MAX||s.bytes+row.bytes>s.cap)){const x=s.rows.shift();await tx(s,'readwrite',o=>o.delete(x.id));s.bytes-=x.bytes;s.seen.delete(x.key);}
        if(row.bytes>s.cap)return;await tx(s,'readwrite',o=>o.put(blob,row.id));s.rows.push(row);diagnostics.saved++;s.end=row.end;s.bytes+=row.bytes;update();
      }).catch(e=>{diagnostics.error=String(e);if(session===s){note('Limite de armazenamento atingido; histórico interrompido.');s.closed=true;}});
    };
  }
  function fragmentLoader(){const Base=Hls.DefaultConfig.loader;return class extends Base{load(ctx,config,callbacks){const capture=session?.capture;return super.load(ctx,config,{...callbacks,onSuccess:(response,stats,context,networkDetails)=>{try{capture?.(ctx.frag,response.data);}catch(e){diagnostics.error=String(e);}callbacks.onSuccess(response,stats,context,networkDetails);}});}};}
  function startMP4(url, source, name){
    reset();mp4={url,source,name};panel.hidden=false;liveButton.hidden=true;
    clipButton.hidden=false;clipButton.disabled=false;clipButton.title='Baixar vídeo completo';clipButton.setAttribute('aria-label','Baixar vídeo completo');
    $('dvrSeek').setAttribute('aria-label','Posição do vídeo');$('dvrSeek').value=0;update();
  }
  function updateMP4(){const el=$('dvrSeek'),d=live.duration,valid=Number.isFinite(d)&&d>0;el.max=valid?d:0;el.disabled=!valid;el.step='0.1';if(!dragging)el.value=valid?live.currentTime:0; $('dvrHistory').textContent=fmt(+el.value)+' / '+fmt(valid?d:0);el.style.setProperty('--progress',(100*Number(el.value)/Math.max(1,valid?d:0))+'%');note('Vídeo completo');}
  function downloadMP4(){const m=mp4;if(!m)return;const url=new URL(m.url,location.href);let target=url;if(url.origin!==location.origin||!['/api/proxy','/api/proxy2'].includes(url.pathname)){target=new URL('/api/proxy',location.origin);target.searchParams.set('url',m.source.url);if(m.source.referer)target.searchParams.set('referer',m.source.referer);if(m.source.userAgent)target.searchParams.set('ua',m.source.userAgent);}target.searchParams.set('download','1');const a=document.createElement('a');a.href=target.href;a.download='video.mp4';document.body.append(a);a.click();a.remove();}
  function update(){if(mp4){updateMP4();return;}const s=session;if(!s||!s.rows.length)return;const first=s.rows[0].start, length=s.end-first;const seek=$('dvrSeek');seek.max=Math.floor(length);seek.disabled=length<3;if(!dragging)seek.value=replay?Math.max(0,Math.min(length,replay.start+replay.video.currentTime-first)):Math.floor(length);if(replay)$('dvrHistory').textContent='−'+fmt(s.end-replay.start-replay.video.currentTime);else $('dvrHistory').innerHTML='<span class="dvr-dot"></span> Ao vivo';$('dvrClip').disabled=length<3;$('dvrClip').hidden=false;$('dvrLive').hidden=false;$('dvrLive').classList.toggle('behind',!!replay);document.body.classList.toggle('dvr-behind',!!replay);seek.style.setProperty('--progress',(100*Number(seek.value)/Math.max(1,length))+'%');if(!s.closed&&!diagnostics.replayError)note('Armazenado neste dispositivo • '+(s.bytes/1e6).toFixed(0)+' MB');}
  function playlist(rows,growing=false){return '#EXTM3U\n#EXT-X-VERSION:3\n'+(growing?'':'#EXT-X-PLAYLIST-TYPE:VOD\n')+'#EXT-X-TARGETDURATION:'+Math.ceil(Math.max(...rows.map(r=>r.duration)))+'\n#EXT-X-MEDIA-SEQUENCE:'+rows[0].id+'\n'+rows.map(r=>(r.discontinuity?'#EXT-X-DISCONTINUITY\n':'')+'#EXTINF:'+r.duration.toFixed(6)+',\nhttps://dvr.invalid/'+r.id+'.ts').join('\n')+(growing?'\n':'\n#EXT-X-ENDLIST\n');}
  function localPlayer(s,rows,video,position,autoplay,growing=false){
    const manifest=playlist(rows), urls=new Map();
    const Base=Hls.DefaultConfig.loader;
    let disposed=false;
    class Loader extends Base {
      load(ctx,config,cb){
        const original=ctx.url, match=original.match(/\/(\d+)\.ts$/);
        this.cancelled=false;
        (async()=>{
          let url=match?urls.get(original):null;
          if(!url){const blob=match?await tx(s,'readonly',o=>o.get(+match[1])):new Blob([growing?playlist(s.rows.length?s.rows:rows,true):manifest],{type:'application/vnd.apple.mpegurl'});
            if(!blob)throw Error('Trecho expirado');if(disposed||this.cancelled)return;
            url=URL.createObjectURL(blob);if(match)urls.set(original,url);}
          if(disposed||this.cancelled)return;
          super.load({...ctx,url},config,{...cb,onSuccess:(response,stats,context,network)=>{if(!match)URL.revokeObjectURL(url);else{URL.revokeObjectURL(url);urls.delete(original);}cb.onSuccess({...response,url:original},stats,ctx,network);}});
        })().catch(e=>{if(!disposed&&!this.cancelled)cb.onError({code:404,text:e.message},ctx,null,this.stats);});
      }
      abort(){this.cancelled=true;super.abort();}
      destroy(){this.cancelled=true;super.destroy();}
    }
    const h=new Hls({loader:Loader,enableWorker:false,startPosition:position,liveSyncDurationCount:3,liveMaxLatencyDurationCount:Infinity,maxLiveSyncPlaybackRate:1,backBufferLength:60,maxBufferLength:30});
    const destroy=h.destroy.bind(h);h.destroy=()=>{disposed=true;destroy();for(const u of urls.values())URL.revokeObjectURL(u);urls.clear();};
    h.on(Hls.Events.MANIFEST_PARSED,()=>{if(autoplay)video.play().catch(e=>note(e.message));});
    h.on(Hls.Events.ERROR,(_,d)=>{if(d.fatal){diagnostics.replayError=d.details;note('Falha ao reproduzir histórico: '+d.details);}});
    h.on(Hls.Events.MEDIA_ATTACHED,()=>h.loadSource('https://dvr.invalid/index.m3u8'));h.attachMedia(video);return h;
  }
  function seek(offset,paused=false,auto=false){const s=session;if(!s?.rows.length)return false;const rows=s.rows.slice(),first=rows[0].start;if(replay){automatic=auto;const t=first+offset-replay.start;const v=replay.video;if(v.seekable.length&&t>=v.seekable.start(0)&&t<=v.seekable.end(v.seekable.length-1)){v.currentTime=t;if(paused)v.pause();else v.play().catch(()=>{});return true;}}closeReplay();automatic=auto;const v=document.createElement('video');v.id='dvrReplay';v.playsInline=true;const media=liveMedia(),host=crmHost();v.volume=media.volume;v.muted=media.muted;const muted=media.muted;media.muted=true;if(host){try{window.jwplayer(host.id).setMute(true);}catch{}host.style.visibility='hidden';}else live.style.visibility='hidden';wrap.append(v);syncGeometry(v);const h=localPlayer(s,rows,v,Math.max(0,Math.min(s.end-first-.3,offset)),!paused,true);replay={video:v,hls:h,start:first,muted,host};for(const event of ['play','pause','playing'])v.addEventListener(event,()=>document.dispatchEvent(new Event('nacaum-player-state')));v.addEventListener('ended',()=>{update();});document.body.classList.add('dvr-behind');return true;}
  $('dvrSeek').addEventListener('input',e=>{automatic=false;dragging=true;const el=e.target;if(mp4){updateMP4();return;}el.style.setProperty('--progress',(100*Number(el.value)/Math.max(1,Number(el.max)))+'%');$('dvrHistory').textContent='−'+fmt(Number(el.max)-Number(el.value));if(replay&&replay.video.seekable.length){const t=session.rows[0].start+Number(el.value)-replay.start;if(t>=replay.video.seekable.start(0)&&t<=replay.video.seekable.end(replay.video.seekable.length-1))replay.video.currentTime=t;}else if(!replay&&+el.value<+el.max-2)seek(+el.value,true);});
  $('dvrSeek').addEventListener('change',e=>{dragging=false;if(mp4){if(Number.isFinite(live.duration))live.currentTime=Math.min(live.duration,+e.target.value);update();return;}seek(+e.target.value);update();});$('dvrLive').onclick=()=>{closeReplay();liveMedia().play().catch(()=>{});update();};
  function selected(){if(!edit)return [];const a=+$('dvrStart').value,b=+$('dvrEnd').value;return edit.rows.filter(r=>r.end>edit.first+a&&r.start<edit.first+b);}
  function editorUpdate(which){const a=$('dvrStart'),b=$('dvrEnd');let x=+a.value,y=+b.value;if(which==='start'){y=Math.min(+b.max,Math.max(x+1,Math.min(y,x+580)));}else{x=Math.max(0,Math.min(y-1,Math.max(x,y-580)));}a.value=x;b.value=y;$('dvrStartLabel').textContent=fmt(x);$('dvrEndLabel').textContent=fmt(y);const rows=selected(),duration=rows.reduce((n,r)=>n+r.duration,0);$('dvrSelection').style.left=(x/edit.length*100)+'%';$('dvrSelection').style.width=((y-x)/edit.length*100)+'%';$('dvrInfo').textContent='Duração aproximada: '+fmt(duration)+' • '+(rows.reduce((n,r)=>n+r.bytes,0)/1e6).toFixed(1)+' MB';$('dvrSave').disabled=busy||!rows.length||duration>600;clearTimeout(previewTimer);if(!busy&&rows.length&&duration<=600)previewTimer=setTimeout(previewSelection,250);}
  $('dvrClip').onclick=()=>{if(mp4){downloadMP4();return;}const s=session;if(!s?.rows.length||s.end-s.rows[0].start<3)return;closeEditor();const rows=s.rows.slice(),first=rows[0].start,length=Math.floor(s.end-first);edit={s,rows,first,length};for(const id of ['dvrStart','dvrEnd']){$(id).min=0;$(id).max=length;}const point=replay?Math.floor(replay.start+replay.video.currentTime-first):length;$('dvrStart').value=Math.max(0,Math.min(length-1,point-30));$('dvrEnd').value=Math.max(1,Math.min(length,point+15));editorUpdate('start');dialog.showModal();};
  $('dvrStart').oninput=()=>editorUpdate('start');$('dvrEnd').oninput=()=>editorUpdate('end');$('dvrClose').onclick=closeEditor;dialog.addEventListener('cancel',e=>{e.preventDefault();closeEditor();});
  function previewSelection(){if(!edit||!dialog.open)return;const rows=selected();if(!rows.length)return;previewHls?.destroy();const v=$('dvrPreview');v.muted=true;previewHls=localPlayer(edit.s,rows,v,0,true);}
  $('dvrSave').onclick=async()=>{if(busy||!edit)return;const rows=selected(),s=edit.s;if(!rows.length||rows.reduce((n,r)=>n+r.duration,0)>600)return;busy=true;editorUpdate();try{const parts=[];for(const r of rows){const b=await tx(s,'readonly',o=>o.get(r.id));if(!b)throw Error('Trecho expirado');parts.push(b);}const blob=await toMP4(parts);const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='nacaum-trecho-'+Date.now()+'.mp4';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);$('dvrInfo').textContent='Trecho exportado em MP4.';}catch(e){$('dvrInfo').textContent='Não foi possível baixar: '+e.message;}finally{busy=false;if(edit)$('dvrSave').disabled=false;}};
  let muxPromise;
  async function toMP4(parts){
    if(!window.muxjs)muxPromise ||= new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/mux.js@6.3.0/dist/mux.min.js';script.onload=resolve;script.onerror=()=>reject(Error('Conversor MP4 indisponível'));document.head.append(script);});
    if(!window.muxjs)await muxPromise;
    const mux=new muxjs.mp4.Transmuxer({keepOriginalTimestamps:false});const output=[];let init=false;
    mux.on('data',segment=>{if(!init){output.push(segment.initSegment);init=true;}output.push(segment.data);});
    try{for(const part of parts){mux.push(new Uint8Array(await part.arrayBuffer()));mux.flush();}if(!init)throw Error('Formato incompatível com MP4');return new Blob(output,{type:'video/mp4'});}finally{mux.dispose();}
  }
  window.NacaumDVR={start,startMP4,reset,closeCrmReplay:()=>{if(replay?.host)closeReplay();},key:()=>session?.key,fragmentLoader,debug:()=>({...diagnostics,segments:session?.rows.length||0,bytes:session?.bytes||0}),video:()=>replay?.video||null,toggle:()=>{if(replay){automatic=false;const v=replay.video;if(v.paused)v.play().catch(()=>{});else v.pause();return true;}if(session?.rows.length&& !liveMedia().paused){return seek(Math.max(0,session.end-session.rows[0].start-3),true);}return false;}};
  function syncGeometry(v){const media=liveMedia(),c=getComputedStyle(media),a=(crmHost()||media).getBoundingClientRect(),b=wrap.getBoundingClientRect();Object.assign(v.style,{left:(a.left-b.left-wrap.clientLeft)+'px',top:(a.top-b.top-wrap.clientTop)+'px',right:'auto',bottom:'auto',width:a.width+'px',height:a.height+'px',objectFit:c.objectFit,objectPosition:c.objectPosition});}
  function recover(){if(!session?.rows.length||replay||!stallAt)return;const elapsed=(Date.now()-stallAt)/1000;stallAt=0;if(elapsed>=30)return;const first=session.rows[0].start;seek(Math.max(0,Math.min(session.end-first-.3,lastLivePosition-first)),false,true);}
  live.addEventListener('timeupdate',()=>{if(!stallAt&&session?.rows.length&&!live.seeking){const end=live.seekable.length?live.seekable.end(live.seekable.length-1):live.currentTime;lastLivePosition=session.end-Math.max(0,end-live.currentTime);}});
  live.addEventListener('waiting',()=>{if(!replay&&!live.paused&&session?.rows.length&&!stallAt)stallAt=Date.now();});
  live.addEventListener('playing',()=>{if(stallAt&&Date.now()-stallAt>800)recover();else stallAt=0;});
  window.NacaumDVR.markStall=()=>{if(!replay&&session?.rows.length&&!stallAt)stallAt=Date.now();};
  for(const event of ['loadedmetadata','durationchange','timeupdate','seeked'])live.addEventListener(event,()=>{if(mp4)updateMP4();});
  setInterval(()=>{if(replay){syncGeometry(replay.video);if(automatic&&session.end-replay.start-replay.video.currentTime>=30){closeReplay();liveMedia().play().catch(()=>{});}}update();},500);window.addEventListener('pagehide',reset);
})();
