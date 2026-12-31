// Engrenagem no painel de canais + categoria +18. Carregar depois do app.js.
(() => {
  const KEY = 'nacaum-adult';
  const close = document.querySelector('#closeChannels');
  if (!close) return;
  let enabled = false, list = [];

  document.head.insertAdjacentHTML('beforeend', `<style>
    #adultGear{margin-left:auto;margin-right:8px;display:grid;place-items:center;color:#cbd5e1;border:1px solid #ffffff24;border-radius:12px;background:#ffffff0b;transition:background .2s,color .2s,border-color .2s}
    #adultGear svg{width:21px;height:21px;transition:transform .25s;pointer-events:none}
    #adultGear:hover,#adultGear[aria-expanded="true"]{color:#2bdac3;background:#2bdac31c;border-color:#2bdac366}
    #adultGear[aria-expanded="true"] svg{transform:rotate(45deg)}
    #adultGear:focus-visible{outline:2px solid #2bdac3;outline-offset:2px}
    #adultMenu{position:absolute;right:12px;top:calc(100% + 6px);z-index:50;padding:12px;border-radius:15px;background:#111827f5;border:1px solid #ffffff22;box-shadow:0 12px 32px #0007;min-width:190px;backdrop-filter:blur(16px)}
    #adultMenu[hidden]{display:none}
    #adultMenu .settings-title{font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#94a3b8;margin:0 0 9px 4px}
    #adultMenu label{display:flex;gap:14px;align-items:center;justify-content:space-between;cursor:pointer;white-space:nowrap;color:#f1f5f9;font-size:13px;font-weight:600;padding:9px;border-radius:10px;background:#ffffff08;position:relative}
    #adultCheck{position:absolute;opacity:0;width:1px;height:1px}
    #adultMenu .settings-switch{width:38px;height:22px;border-radius:20px;background:#475569;position:relative;flex-shrink:0;transition:background .2s}
    #adultMenu .settings-switch:after{content:'';position:absolute;top:3px;left:3px;width:16px;height:16px;background:#fff;border-radius:50%;transition:transform .2s;box-shadow:0 1px 4px #0004}
    #adultCheck:checked + .settings-switch{background:#0dba9e}
    #adultCheck:checked + .settings-switch:after{transform:translateX(16px)}
    #adultCheck:focus-visible + .settings-switch{outline:2px solid #2bdac3;outline-offset:3px}
    #adultCheck:disabled + .settings-switch{opacity:.5}
    #adultStatus:not(:empty){display:block;margin:8px 4px 0;color:#94a3b8;font-size:11px;white-space:normal}
    .channel-panel .panel-title{position:relative}
  </style>`);
  close.insertAdjacentHTML('beforebegin', `<button type="button" id="adultGear" class="live-icon" title="Configurações" aria-label="Configurações" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2h0a2 2 0 0 1 2 2v.18a2 2 0 0 0 1 1.73l.43.25a2 2 0 0 0 2 0l.16-.09a2 2 0 0 1 2.73.73l.2.35a2 2 0 0 1-.73 2.73l-.16.09a2 2 0 0 0-1 1.74v.5a2 2 0 0 0 1 1.74l.16.09a2 2 0 0 1 .73 2.73l-.2.35a2 2 0 0 1-2.73.73l-.16-.09a2 2 0 0 0-2 0l-.43.25a2 2 0 0 0-1 1.73V20a2 2 0 0 1-2 2h0a2 2 0 0 1-2-2v-.18a2 2 0 0 0-1-1.73l-.43-.25a2 2 0 0 0-2 0l-.16.09a2 2 0 0 1-2.73-.73l-.2-.35a2 2 0 0 1 .73-2.73l.16-.09a2 2 0 0 0 1-1.74v-.5a2 2 0 0 0-1-1.74l-.16-.09a2 2 0 0 1-.73-2.73l.2-.35a2 2 0 0 1 2.73-.73l.16.09a2 2 0 0 0 2 0l.43-.25a2 2 0 0 0 1-1.73V4a2 2 0 0 1 2-2Z"/><circle cx="12" cy="12" r="3"/></svg></button>
    <div id="adultMenu" hidden><div class="settings-title">Configurações</div><label><span>Canais +18</span><input type="checkbox" id="adultCheck"><span class="settings-switch" aria-hidden="true"></span></label><small id="adultStatus"></small></div>`);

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
