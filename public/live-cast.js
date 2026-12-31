(() => {
  const host = document.querySelector('.video-wrap');
  if (!host) return;
  const glyph = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18v14h-8M3 11a8 8 0 0 1 8 8M3 15a4 4 0 0 1 4 4M3 19h.01"/></svg>';
  const button = document.createElement('button');
  button.type = 'button'; button.id = 'nacaumCastButton'; button.className = 'live-icon';
  button.title = 'Transmitir para TV'; button.setAttribute('aria-label', button.title); button.innerHTML = glyph;
  const dialog = document.createElement('dialog'); dialog.className = 'nacaum-cast-dialog';
  dialog.innerHTML = `<h2>Transmitir para dispositivo</h2><p class="cast-description"></p><button type="button" class="cast-choice">${glyph}<span><strong>Chromecast</strong><small>Transmitir para Chromecast ou TV com Google Cast</small></span></button><p class="cast-status" role="status" aria-live="polite"></p><button type="button" class="cast-stop" hidden>Parar transmissão</button><button type="button" class="cast-cancel">Cancelar</button>`;
  host.append(button, dialog);
  const choice = dialog.querySelector('.cast-choice'), status = dialog.querySelector('.cast-status'), stop = dialog.querySelector('.cast-stop');
  let context, ready = false;
  function update() { stop.hidden = !context?.getCurrentSession(); button.classList.toggle('cast-connected', !stop.hidden); }
  function init() {
    if (ready || !window.cast?.framework || !window.chrome?.cast) return;
    try {
      context = cast.framework.CastContext.getInstance();
      context.setOptions({receiverApplicationId: chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID, autoJoinPolicy: chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED});
      context.addEventListener(cast.framework.CastContextEventType.SESSION_STATE_CHANGED, update);
      ready = true; update();
    } catch { ready = false; }
  }
  const previous = window.__onGCastApiAvailable;
  window.__onGCastApiAvailable = (available, error) => { if (typeof previous === 'function') previous(available,error); if (available) init(); };
  const sdk = document.createElement('script'); sdk.src = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1'; sdk.async = true; document.head.append(sdk); init();
  button.addEventListener('click', () => {
    const media = window.nacaumCastMedia?.();
    dialog.querySelector('.cast-description').textContent = media ? `Escolha como deseja transmitir “${media.title}”` : 'Selecione um canal para transmitir.';
    status.textContent = ''; update(); dialog.showModal();
  });
  dialog.querySelector('.cast-cancel').onclick = () => dialog.close();
  stop.onclick = () => { context?.endCurrentSession(true); update(); status.textContent = 'Transmissão encerrada.'; };
  choice.onclick = async () => {
    init(); const media = window.nacaumCastMedia?.();
    if (!media) { status.textContent = 'Nenhum canal disponível para transmitir.'; return; }
    if (!ready) { status.textContent = 'Google Cast indisponível neste navegador. Use Chrome compatível e conecte a TV à mesma rede Wi-Fi.'; return; }
    choice.disabled = true; status.textContent = 'Escolha sua TV…';
    try {
      if (!context.getCurrentSession()) await context.requestSession();
      const session = context.getCurrentSession(); if (!session) throw new Error('Sem sessão');
      const info = new chrome.cast.media.MediaInfo(media.url, 'application/x-mpegURL');
      info.streamType = chrome.cast.media.StreamType.LIVE;
      info.metadata = new chrome.cast.media.GenericMediaMetadata(); info.metadata.title = media.title;
      const request = new chrome.cast.media.LoadRequest(info); request.autoplay = true;
      await session.loadMedia(request);
      status.textContent = 'Transmissão enviada à TV.'; update();
    } catch (error) { status.textContent = 'Não foi possível transmitir. Verifique a TV, a rede e a compatibilidade do servidor.'; console.warn('[Cast]', error?.code || error?.message || 'Falha'); }
    finally { choice.disabled = false; }
  };
})();
