/* Controles e programação dentro da superfície fullscreen do player. */
(() => {
  const mobile = window.matchMedia('(max-width: 800px)');
  const player = document.querySelector('.player-panel');
  const wrap = document.querySelector('.video-wrap');
  const video = document.getElementById('video');
  const controls = document.getElementById('liveControls');
  const guide = document.getElementById('liveGuide');
  const fullGuide = document.getElementById('fullGuide');
  if (!player || !wrap || !video || !controls || !guide || !fullGuide) return;

  const panel = document.querySelector('.channel-panel');
  const landscape = window.matchMedia('(orientation: landscape)');
  const homes = new Map();
  for (const element of [controls, guide, fullGuide, panel].filter(Boolean)) {
    const anchor = document.createComment('posição original: ' + element.id);
    element.before(anchor);
    homes.set(element, anchor);
  }
  function moveToPlayer() {
    for (const element of [controls, guide, fullGuide]) wrap.append(element);
  }
  function restore() {
    for (const [element, anchor] of homes) anchor.after(element);
  }
  function updateLayout() {
    const fullscreen = (document.fullscreenElement || document.webkitFullscreenElement) === wrap;
    const landscapeFullscreen = fullscreen && landscape.matches;
    if (panel) {
      if (landscapeFullscreen) {
        if (panel.parentElement !== wrap) wrap.append(panel);
      } else if (panel.parentElement === wrap) {
        homes.get(panel).after(panel);
      }
    }
    if (mobile.matches || fullscreen) {
      moveToPlayer();
      video.controls = false;
      controls.setAttribute('tabindex', '0');
      controls.setAttribute('aria-label', 'Controles do player; deslize para ver mais opções');
      document.body.classList.remove('mobile-player-controls-hidden');
    } else {
      restore();
      video.controls = false;
      controls.removeAttribute('tabindex');
      controls.setAttribute('aria-label', 'Controles de TV');
    }
  }
  mobile.addEventListener('change', updateLayout);
  landscape.addEventListener('change', updateLayout);
  document.addEventListener('fullscreenchange', updateLayout);
  document.addEventListener('webkitfullscreenchange', updateLayout);
  updateLayout();

  wrap.addEventListener('click', event => {
    if (!mobile.matches || event.target.closest('button,input,.live-controls,.guide-panel,.full-guide')) return;
    // O temporizador único de live-controls.js controla a visibilidade.
  });
})();
