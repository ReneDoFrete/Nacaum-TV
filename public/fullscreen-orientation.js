/* Rotate mobile players only during actual fullscreen. */
(() => {
  const mobile = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && matchMedia('(pointer: coarse)').matches);
  const orientation = screen.orientation;
  let active = false, generation = 0, nativeVideo = null;
  const isFullscreen = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement || nativeVideo?.webkitDisplayingFullscreen);
  function sync() {
    const next = mobile() && isFullscreen();
    if (next === active) return;
    active = next;
    const token = ++generation;
    if (!next) { try { orientation?.unlock?.(); } catch (_) {} return; }
    if (!orientation?.lock) return;
    try {
      Promise.resolve(orientation.lock('landscape')).then(() => {
        if (token !== generation && !active) { try { orientation.unlock?.(); } catch (_) {} }
      }).catch(() => {});
    } catch (_) {}
  }
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  document.addEventListener('webkitbeginfullscreen', e => { nativeVideo = e.target; sync(); }, true);
  document.addEventListener('webkitendfullscreen', () => { nativeVideo = null; sync(); }, true);
  window.addEventListener('pagehide', () => { if (active) { active = false; ++generation; try { orientation?.unlock?.(); } catch (_) {} } });
  sync();
})();
