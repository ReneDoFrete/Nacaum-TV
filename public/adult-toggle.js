// Engrenagem no painel de canais + categoria +18. Carregar depois do app.js.
(() => {
  const KEY = 'nacaum-adult';
  const close = document.querySelector('#closeChannels');
  if (!close) return;
  let enabled = false, list = [];

  document.head.insertAdjacentHTML('beforeend', `<style>
    #adultGear{margin-left:auto;margin-right:8px}
    #adultMenu{position:absolute;right:12px;top:52px;z-index:50;padding:12px 14px;border-radius:12px;background:#111827;border:1px solid #ffffff22;box-shadow:0 8px 24px #0008}
    #adultMenu[hidden]{display:none}
    #adultMenu label{display:flex;gap:10px;align-items:center;cursor:pointer;white-space:nowrap;color:#fff}
    .channel-panel .panel-title{position:relative}
  </style>`);
  close.insertAdjacentHTML('beforebegin', `<button type="button" id="adultGear" class="live-icon" title="Configurações" aria-label="Configurações" aria-expanded="false">⚙</button>
    <div id="adultMenu" hidden><label><input type="checkbox" id="adultCheck"> Canais +18</label><small id="adultStatus"></small></div>`);

  const gear = document.querySelector('#adultGear'), menu = document.querySelector('#adultMenu'),
        check = document.querySelector('#adultCheck'), status = document.querySelector('#adultStatus');

  // O app.js chama renderFilters() sempre que troca state.channels, então a lista +18 é reaplicada aqui.
  const originalFilters = window.renderFilters;
  window.renderFilters = function () {
    state.channels = state.channels.filter(c => !c.adult).concat(enabled ? list : []);
    originalFilters();
  };
  function refresh() {
    window.renderFilters();
    renderChannels();
    document.querySelector('#channelCount').textContent = `${state.channels.length} canal(is)`;
  }

  async function enable() {
    check.disabled = true;
    status.textContent = ' carregando…';
    try {
      const r = await fetch('/api/restritos', { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      list = await r.json();
      enabled = true;
      try { localStorage.setItem(KEY, '1'); } catch {}
      status.textContent = '';
      refresh();
    } catch (e) {
      check.checked = false;
      status.textContent = ' falhou (' + e.message + ')';
    } finally {
      check.disabled = false;
    }
  }

  function disable() {
    const watchingAdult = list.some(c => c.id === state.selected);
    enabled = false;
    try { localStorage.removeItem(KEY); } catch {}
    if (state.category === '+18') state.category = 'Todos';
    refresh();
    if (watchingAdult && state.channels[0]) selectChannel(state.channels[0].id);
  }

  gear.addEventListener('click', e => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
    gear.setAttribute('aria-expanded', String(!menu.hidden));
  });
  menu.addEventListener('click', e => e.stopPropagation());
  document.addEventListener('click', () => { menu.hidden = true; gear.setAttribute('aria-expanded', 'false'); });
  check.addEventListener('change', () => {
    if (!check.checked) return disable();
    if (!confirm('Conteúdo adulto. Você confirma que tem 18 anos ou mais?')) { check.checked = false; return; }
    enable();
  });

  let saved = false;
  try { saved = localStorage.getItem(KEY) === '1'; } catch {}
  if (saved) { check.checked = true; enable(); }
})();
