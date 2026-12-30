/* Local DVR: only clear MPEG-TS HLS segments, no extra origin requests. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const live = $('video'), wrap = live.parentElement;
  const MAX = 3600, CAP = 2 * 1024 ** 3;
  let session, replay, serial = 0, busy = false, seekGeneration=0, dragging=false;
  let diagnostics = {};
  const panel = document.createElement('section');
  panel.id = 'dvrPanel'; panel.hidden = true;
  panel.innerHTML = `<div class="dvr-line"><span id="dvrHistory">Histórico local</span><input id="dvrSeek" type="range" min="0" max="0" step="1" value="0" aria-label="Retroceder transmissão"><button id="dvrLive" type="button">● Ao vivo</button><button id="dvrClip" type="button">↓ Baixar trecho</button></div><small id="dvrNote" aria-live="polite"></small>`;
  $("liveControls").prepend(panel);
  const dialog = document.createElement('dialog');
  dialog.id = 'dvrEditor';
  dialog.innerHTML = `<header><strong>Recortar transmissão</strong><button id="dvrClose" type="button" aria-label="Fechar">✕</button></header><video id="dvrPreview" controls playsinline></video><div id="dvrTrack"><div id="dvrSelection"></div></div><label>Início <output id="dvrStartLabel"></output><input id="dvrStart" type="range" step="1"></label><label>Fim <output id="dvrEndLabel"></output><input id="dvrEnd" type="range" step="1"></label><p id="dvrInfo"></p><div class="dvr-line"><button id="dvrPreviewBtn" type="button">Visualizar trecho</button><button id="dvrSave" type="button">Baixar vídeo</button></div><small>O corte é ajustado aos segmentos disponíveis. Use somente conteúdo cuja gravação e compartilhamento sejam autorizados.</small>`;
  document.body.append(dialog);
  const fmt = n => { n=Math.max(0,Math.floor(n)); return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':'); };
  const note = t => { $('dvrNote').textContent=t; };
  const request = r => new Promise((ok,fail)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);});
  function open(name) { return new Promise((ok,fail)=>{ const r=indexedDB.open(name,1); r.onupgradeneeded=()=>r.result.createObjectStore('segments');r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error); }); }
  async function tx(s, mode, fn) { const db=await s.db; return new Promise((ok,fail)=>{const t=db.transaction('segments',mode);let result;try{const r=fn(t.objectStore('segments'));if(r)r.onsuccess=()=>result=r.result;}catch(e){fail(e);return;}t.oncomplete=()=>ok(result);t.onerror=()=>fail(t.error);t.onabort=()=>fail(t.error);}); }
  function closeReplay() { seekGeneration++; if(!replay)return; const r=replay;replay=null;r.hls?.destroy();r.video.remove();live.style.visibility='';live.muted=r.video.muted;live.volume=r.video.volume; }
  let previewHls, previewEnd=0, edit;
  function closeEditor(){ if(previewHls){previewHls.destroy();previewHls=null;} $('dvrPreview').removeAttribute('src');$('dvrPreview').load();edit=null;if(dialog.open)dialog.close(); }
  function reset(){closeEditor();closeReplay();const old=session;session=null;panel.hidden=true;if(old){old.closed=true;old.queue.finally(async()=>{try{(await old.db).close();indexedDB.deleteDatabase(old.name);}catch{}});}}
  function start(hls){reset();if(!window.indexedDB)return;const name='nacaum-dvr-'+Date.now()+'-'+Math.random().toString(36).slice(2);const s={name,db:open(name),queue:Promise.resolve(),rows:[],bytes:0,end:0,closed:false,seen:new Set(),cap:CAP};session=s;diagnostics={received:0,saved:0,rejected:0,last:null};panel.hidden=false;$('dvrSeek').max=0;$('dvrSeek').value=0;$('dvrSeek').disabled=true;$('dvrClip').disabled=true;$('dvrClip').hidden=true;$('dvrLive').hidden=true;$('dvrHistory').textContent='Histórico local';note('Acumulando histórico local…');s.db.catch(()=>{if(session===s)note('Armazenamento local indisponível.');});navigator.storage?.estimate?.().then(e=>{if(e.quota)s.cap=Math.min(CAP,Math.max(0,(e.quota-(e.usage||0))*.65));}).catch(()=>{});
    s.capture=(f,p)=>{if(session!==s||s.closed)return;diagnostics.received++;diagnostics.last={type:f?.type,sn:f?.sn,duration:f?.duration,bytes:p?.byteLength};if(!f||f.type!=='main'||!Number.isFinite(Number(f.sn))||f.sn==='initSegment'||!p||!f.duration||f.duration>60){diagnostics.rejected++;return;}
      const a=new Uint8Array(p);if(f.decryptdata?.encrypted||f.decryptdata?.method&&f.decryptdata.method!=='NONE'||a[0]!==0x47||a.length<188||a[188]!==0x47){diagnostics.rejected++;if(!s.rows.length)note('Histórico indisponível para este formato de transmissão.');return;}
      const key=f.cc+':'+f.sn;if(s.seen.has(key))return;s.seen.add(key);const row={id:++serial,key,sn:Number(f.sn),cc:f.cc,level:f.level,duration:f.duration,bytes:a.byteLength};
      const blob=new Blob([a]);
      s.queue=s.queue.then(async()=>{if(s.closed)return;const last=s.rows.at(-1);if(last&&(row.sn!==last.sn+1||row.cc!==last.cc||row.level!==last.level)){await tx(s,'readwrite',o=>o.clear());s.rows=[];s.bytes=0;s.end=0;closeEditor();closeReplay();}row.start=s.end;row.end=row.start+row.duration;
        while(s.rows.length&&(row.end-s.rows[0].start>MAX||s.bytes+row.bytes>s.cap)){const x=s.rows.shift();await tx(s,'readwrite',o=>o.delete(x.id));s.bytes-=x.bytes;s.seen.delete(x.key);}
        if(row.bytes>s.cap)return;await tx(s,'readwrite',o=>o.put(blob,row.id));s.rows.push(row);diagnostics.saved++;s.end=row.end;s.bytes+=row.bytes;update();
      }).catch(e=>{diagnostics.error=String(e);if(session===s){note('Limite de armazenamento atingido; histórico interrompido.');s.closed=true;}});
    };
  }
  function fragmentLoader(){const Base=Hls.DefaultConfig.loader;return class extends Base{load(ctx,config,callbacks){const capture=session?.capture;return super.load(ctx,config,{...callbacks,onSuccess:(response,stats,context,networkDetails)=>{try{capture?.(ctx.frag,response.data);}catch(e){diagnostics.error=String(e);}callbacks.onSuccess(response,stats,context,networkDetails);}});}};}
  function update(){const s=session;if(!s||!s.rows.length)return;const first=s.rows[0].start, length=s.end-first;const seek=$('dvrSeek');seek.max=Math.floor(length);seek.disabled=length<3;if(!dragging)seek.value=replay?Math.max(0,Math.min(length,replay.start+replay.video.currentTime-first)):Math.floor(length);$('dvrHistory').textContent=replay?'−'+fmt(s.end-replay.start-replay.video.currentTime):'Histórico '+fmt(length);$('dvrClip').disabled=length<3;$('dvrClip').hidden=!replay;$('dvrLive').hidden=!replay;seek.style.setProperty('--progress',(100*Number(seek.value)/Math.max(1,length))+'%');if(!s.closed&&!diagnostics.replayError)note('Armazenado neste dispositivo • '+(s.bytes/1e6).toFixed(0)+' MB');}
  function playlist(rows){return '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-PLAYLIST-TYPE:VOD\n#EXT-X-TARGETDURATION:'+Math.ceil(Math.max(...rows.map(r=>r.duration)))+'\n#EXT-X-MEDIA-SEQUENCE:0\n'+rows.map(r=>'#EXTINF:'+r.duration.toFixed(6)+',\nhttps://dvr.invalid/'+r.id+'.ts').join('\n')+'\n#EXT-X-ENDLIST\n';}
  function localPlayer(s,rows,video,position,autoplay){
    const manifest=playlist(rows), urls=new Map();
    const Base=Hls.DefaultConfig.loader;
    let disposed=false;
    class Loader extends Base {
      load(ctx,config,cb){
        const original=ctx.url, match=original.match(/\/(\d+)\.ts$/);
        this.cancelled=false;
        (async()=>{
          let url=urls.get(original);
          if(!url){const blob=match?await tx(s,'readonly',o=>o.get(+match[1])):new Blob([manifest],{type:'application/vnd.apple.mpegurl'});
            if(!blob)throw Error('Trecho expirado');if(disposed||this.cancelled)return;
            url=URL.createObjectURL(blob);urls.set(original,url);}
          if(disposed||this.cancelled)return;
          super.load({...ctx,url},config,{...cb,onSuccess:(response,stats,context,network)=>cb.onSuccess({...response,url:original},stats,ctx,network)});
        })().catch(e=>{if(!disposed&&!this.cancelled)cb.onError({code:404,text:e.message},ctx,null,this.stats);});
      }
      abort(){this.cancelled=true;super.abort();}
      destroy(){this.cancelled=true;super.destroy();}
    }
    const h=new Hls({loader:Loader,enableWorker:false,startPosition:position,backBufferLength:30,maxBufferLength:30});
    const destroy=h.destroy.bind(h);h.destroy=()=>{disposed=true;destroy();for(const u of urls.values())URL.revokeObjectURL(u);urls.clear();};
    h.on(Hls.Events.MANIFEST_PARSED,()=>{if(autoplay)video.play().catch(e=>note(e.message));});
    h.on(Hls.Events.ERROR,(_,d)=>{if(d.fatal){diagnostics.replayError=d.details;note('Falha ao reproduzir histórico: '+d.details);}});
    h.on(Hls.Events.MEDIA_ATTACHED,()=>h.loadSource('https://dvr.invalid/index.m3u8'));h.attachMedia(video);return h;
  }
  function seek(offset,paused=false){const s=session;if(!s?.rows.length)return false;const rows=s.rows.slice(),first=rows[0].start;closeReplay();const v=document.createElement('video');v.id='dvrReplay';v.playsInline=true;v.volume=live.volume;v.muted=live.muted;const muted=live.muted;live.muted=true;live.style.visibility='hidden';wrap.append(v);const h=localPlayer(s,rows,v,Math.max(0,Math.min(s.end-first-.3,offset)),!paused);replay={video:v,hls:h,start:first,muted};for(const event of ['play','pause','playing'])v.addEventListener(event,()=>document.dispatchEvent(new Event('nacaum-player-state')));v.addEventListener('ended',()=>{closeReplay();update();});return true;}
  $('dvrSeek').addEventListener('input',e=>{dragging=true;const el=e.target;el.style.setProperty('--progress',(100*Number(el.value)/Math.max(1,Number(el.max)))+'%');$('dvrHistory').textContent='−'+fmt(Number(el.max)-Number(el.value));});
  $('dvrSeek').addEventListener('change',e=>{dragging=false;if(+e.target.value>=+e.target.max-2)closeReplay();else seek(+e.target.value);update();});$('dvrLive').onclick=()=>{closeReplay();live.play().catch(()=>{});update();};
  function selected(){if(!edit)return [];const a=+$('dvrStart').value,b=+$('dvrEnd').value;return edit.rows.filter(r=>r.end>edit.first+a&&r.start<edit.first+b);}
  function editorUpdate(which){const a=$('dvrStart'),b=$('dvrEnd');let x=+a.value,y=+b.value;if(which==='start'){y=Math.min(+b.max,Math.max(x+1,Math.min(y,x+580)));}else{x=Math.max(0,Math.min(y-1,Math.max(x,y-580)));}a.value=x;b.value=y;$('dvrStartLabel').textContent=fmt(x);$('dvrEndLabel').textContent=fmt(y);const rows=selected(),duration=rows.reduce((n,r)=>n+r.duration,0);$('dvrSelection').style.left=(x/edit.length*100)+'%';$('dvrSelection').style.width=((y-x)/edit.length*100)+'%';$('dvrInfo').textContent='Duração aproximada: '+fmt(duration)+' • '+(rows.reduce((n,r)=>n+r.bytes,0)/1e6).toFixed(1)+' MB';$('dvrSave').disabled=busy||!rows.length||duration>600;$('dvrPreviewBtn').disabled=!rows.length||duration>600;}
  $('dvrClip').onclick=()=>{const s=session;if(!s?.rows.length||!replay)return;closeEditor();const rows=s.rows.slice(),first=rows[0].start,length=Math.floor(s.end-first);edit={s,rows,first,length};for(const id of ['dvrStart','dvrEnd']){$(id).min=0;$(id).max=length;}const point=replay?Math.floor(replay.start+replay.video.currentTime-first):length;$('dvrStart').value=Math.max(0,Math.min(length-1,point-30));$('dvrEnd').value=Math.max(1,Math.min(length,point+15));editorUpdate('start');dialog.showModal();};
  $('dvrStart').oninput=()=>editorUpdate('start');$('dvrEnd').oninput=()=>editorUpdate('end');$('dvrClose').onclick=closeEditor;dialog.addEventListener('cancel',e=>{e.preventDefault();closeEditor();});
  $('dvrPreviewBtn').onclick=()=>{const rows=selected();if(!rows.length)return;previewHls?.destroy();previewHls=localPlayer(edit.s,rows,$('dvrPreview'),0,true);};
  $('dvrSave').onclick=async()=>{if(busy||!edit)return;const rows=selected(),s=edit.s;if(!rows.length||rows.reduce((n,r)=>n+r.duration,0)>600)return;busy=true;editorUpdate();try{const parts=[];for(const r of rows){const b=await tx(s,'readonly',o=>o.get(r.id));if(!b)throw Error('Trecho expirado');parts.push(b);}const blob=new Blob(parts,{type:'video/mp2t'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='nacaum-trecho-'+Date.now()+'.ts';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);$('dvrInfo').textContent='Trecho exportado em MPEG-TS (.ts).';}catch(e){$('dvrInfo').textContent='Não foi possível baixar: '+e.message;}finally{busy=false;if(edit)$('dvrSave').disabled=false;}};
  window.NacaumDVR={start,reset,fragmentLoader,debug:()=>({...diagnostics,segments:session?.rows.length||0,bytes:session?.bytes||0}),video:()=>replay?.video||null,toggle:()=>{if(replay){const v=replay.video;if(v.paused)v.play().catch(()=>{});else v.pause();return true;}if(session?.rows.length&& !live.paused){return seek(Math.max(0,session.end-session.rows[0].start-3),true);}return false;}};
  setInterval(update,1000);window.addEventListener('pagehide',reset);
})();
