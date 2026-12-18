(() => {
  'use strict';
  const CAMPAIGN_URL = 'https://hopefy.org/403804';
  if (document.getElementById('nacaum-donation-trigger')) return;

  const isLivePage = /(?:^|\/)live\.html(?:$|[?#])/.test(location.pathname);
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.id = 'nacaum-donation-trigger';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', 'nacaum-donation-modal');
  trigger.innerHTML = '<span class="donation-heart" aria-hidden="true">♥</span><span>Apoie o Naçaum TV</span><span class="donation-noads">SEM ADS</span>';

  const modal = document.createElement('div');
  modal.id = 'nacaum-donation-modal';
  modal.hidden = true;
  modal.innerHTML = `
    <section class="donation-dialog" role="dialog" aria-modal="true" aria-labelledby="nacaum-donation-title">
      <button class="donation-close" type="button" aria-label="Fechar">×</button>
      <div class="donation-kicker"><span>●</span> Comunidade NaçaumTV</div>
      <h2 id="nacaum-donation-title">Ajude a manter o NaçaumTV 100% gratuito</h2>
      <p class="donation-lead">Sem anúncios e sem mensalidade.</p>
      <p>O <strong>NaçaumTV</strong> é um site de streaming com diversos conteúdos liberados para você.</p>
      <p>O desenvolvimento, as atualizações e a hospedagem do site custam dinheiro todo mês.</p>
      <div class="donation-highlight"><strong>Quem puder ajudar com qualquer valor</strong> faz uma diferença enorme para o NaçaumTV continuar gratuito, atualizado e sem anúncios.</div>
      <div class="donation-benefits">
        <div class="donation-benefit"><span class="donation-benefit-icon">⊘</span><div><strong>Zero anúncios</strong><small>Nada interrompendo o que você usa</small></div></div>
        <div class="donation-benefit"><span class="donation-benefit-icon">↻</span><div><strong>Atualizações constantes</strong><small>Melhorias e correções para o app e o site</small></div></div>
        <div class="donation-benefit"><span class="donation-benefit-icon">♡</span><div><strong>Sem mensalidade</strong><small>O site é gratuito para todo mundo</small></div></div>
      </div>
      <div class="donation-checkout">
        <span class="donation-pix-label">DOAÇÃO SEGURA</span>
        <p>Escolha o valor que deseja contribuir e a forma de pagamento diretamente na página de doação.</p>
        <a class="donation-contribute" href="${CAMPAIGN_URL}" target="_blank" rel="noopener noreferrer">
          <span aria-hidden="true">♥</span> Contribuir com o Naçaum TV <span aria-hidden="true">↗</span>
        </a>
        <small class="donation-checkout-note">Você será direcionado à página segura da campanha na Hopefy.</small>
      </div>
      <p class="donation-footnote">A contribuição ajuda a manter o NaçaumTV no ar. Muito obrigado por apoiar o projeto!</p>
    </section>`;
  document.body.append(trigger, modal);

  const closeBtn = modal.querySelector('.donation-close');
  let saved = (() => { try { return JSON.parse(localStorage.getItem('nacaumDonationPosition') || 'null'); } catch { return null; } })();

  function applyPosition(pos) {
    trigger.classList.remove('donation-in-header');
    trigger.style.position = 'fixed';
    trigger.style.left = `${Math.max(0, Math.min(innerWidth - trigger.offsetWidth, pos.x))}px`;
    trigger.style.top = `${Math.max(0, Math.min(innerHeight - trigger.offsetHeight, pos.y))}px`;
    trigger.style.right = 'auto'; trigger.style.bottom = 'auto';
  }
  if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) applyPosition(saved);
  else if (isLivePage && innerWidth > 760) {
    const brand = document.querySelector('.topbar .brand');
    if (brand) { trigger.classList.add('donation-in-header'); brand.insertAdjacentElement('afterend', trigger); }
  }

  function openModal() { modal.hidden = false; document.body.style.overflow = 'hidden'; closeBtn.focus(); }
  function closeModal() { modal.hidden = true; document.body.style.overflow = ''; trigger.focus(); }
  trigger.addEventListener('click', openModal);
  closeBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

  let pointerStart = null, moved = false;
  trigger.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const rect = trigger.getBoundingClientRect();
    pointerStart = { id: e.pointerId, startX: e.clientX, startY: e.clientY, left: rect.left, top: rect.top };
    moved = false;
  });
  trigger.addEventListener('pointermove', e => {
    if (!pointerStart || pointerStart.id !== e.pointerId) return;
    const dx = e.clientX - pointerStart.startX, dy = e.clientY - pointerStart.startY;
    if (!moved && Math.hypot(dx, dy) < 7) return;
    moved = true; trigger.setPointerCapture(e.pointerId); trigger.classList.add('donation-dragging');
    if (trigger.parentElement !== document.body) document.body.append(trigger);
    applyPosition({ x: pointerStart.left + dx, y: pointerStart.top + dy });
  });
  trigger.addEventListener('pointerup', () => {
    if (moved) {
      const rect = trigger.getBoundingClientRect();
      saved = { x: rect.left, y: rect.top };
      try { localStorage.setItem('nacaumDonationPosition', JSON.stringify(saved)); } catch {}
      trigger.classList.remove('donation-dragging');
      trigger.dataset.dragged = '1'; setTimeout(() => delete trigger.dataset.dragged, 80);
    }
    pointerStart = null;
  });
  trigger.addEventListener('click', e => { if (trigger.dataset.dragged) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  addEventListener('resize', () => { if (saved) applyPosition(saved); });

  const syncVisibility = () => {
    const cinema = document.getElementById('cinema');
    const inCinema = cinema && !cinema.hidden;
    const playerFullscreen = !!document.fullscreenElement;
    trigger.style.visibility = (inCinema || playerFullscreen) ? 'hidden' : '';
  };
  document.addEventListener('fullscreenchange', syncVisibility);
  const cinema = document.getElementById('cinema');
  if (cinema) new MutationObserver(syncVisibility).observe(cinema, { attributes: true, attributeFilter: ['hidden','class','style'] });
  syncVisibility();
})();