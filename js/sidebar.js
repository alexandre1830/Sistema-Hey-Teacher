/* ==========================================================================
   SIDEBAR.JS — Comportamento do menu lateral
   ========================================================================== */

window.HT = window.HT || {};

HT.sidebar = (() => {

  /* ====== Computador: menu recolhido (só ícones) ou aberto ======
     Recolhido é o padrão. A escolha fica guardada neste navegador e é
     aplicada no <head> de cada página, antes de o menu aparecer. */
  const KEY     = 'ht_menu';
  const OPENED  = 'aberto';
  const root    = document.documentElement;
  const desktop = window.matchMedia('(min-width: 768px)');

  const isExpanded = () => root.getAttribute('data-menu') === OPENED;

  function setExpanded(expanded) {
    if (expanded) root.setAttribute('data-menu', OPENED);
    else          root.removeAttribute('data-menu');
    try { localStorage.setItem(KEY, expanded ? OPENED : 'recolhido'); } catch (e) { /* sem armazenamento */ }
  }

  function syncToggle(toggle) {
    if (!toggle) return;
    if (!desktop.matches) {
      toggle.setAttribute('aria-label', 'Abrir menu');
      toggle.removeAttribute('title');
      toggle.removeAttribute('aria-expanded');
      return;
    }
    const label = isExpanded() ? 'Recolher menu' : 'Expandir menu';
    toggle.setAttribute('aria-label', label);
    toggle.setAttribute('title', label);
    toggle.setAttribute('aria-expanded', String(isExpanded()));
  }

  /* ====== Nome do item ao lado do ícone, com o menu recolhido ====== */
  function initTips(sidebar) {
    const tip = document.createElement('div');
    tip.className = 'nav-tip';
    tip.hidden = true;
    tip.setAttribute('aria-hidden', 'true');
    document.body.appendChild(tip);

    const hide = () => { tip.hidden = true; };

    function show(e) {
      const item = e.target.closest('.nav-link, #openProfileBtn, #settingsBtn');
      if (!item || !desktop.matches || isExpanded()) return hide();
      tip.textContent = item.querySelector('.nav-label')?.textContent || item.getAttribute('aria-label');
      const box = item.getBoundingClientRect();
      tip.style.left = `${sidebar.getBoundingClientRect().right + 8}px`;
      tip.style.top  = `${box.top + box.height / 2}px`;
      tip.hidden = false;
    }

    sidebar.addEventListener('mouseover', show);
    sidebar.addEventListener('mouseleave', hide);
    sidebar.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) show(e); });
    sidebar.addEventListener('focusout', hide);
    sidebar.addEventListener('click', hide);
    sidebar.addEventListener('scroll', hide, true);
  }

  function init() {
    const sidebar  = document.getElementById('sidebar');
    const overlay  = document.getElementById('sidebarOverlay');
    const toggle   = document.getElementById('sidebarToggle');
    const closeBtn = document.getElementById('sidebarClose');

    if (!sidebar) return;

    function open() {
      sidebar.classList.add('is-open');
      overlay.classList.add('is-visible');
      overlay.style.display = 'block';
      document.body.classList.add('sidebar-open');
    }

    function close() {
      sidebar.classList.remove('is-open');
      overlay.classList.remove('is-visible');
      document.body.classList.remove('sidebar-open');
      setTimeout(() => {
        if (!sidebar.classList.contains('is-open')) overlay.style.display = '';
      }, 300);
    }

    toggle?.addEventListener('click', () => {
      if (!desktop.matches) return open();
      setExpanded(!isExpanded());
      syncToggle(toggle);
      // O calendário só recalcula a largura quando a janela avisa
      setTimeout(() => window.dispatchEvent(new Event('resize')), 300);
    });
    desktop.addEventListener('change', () => syncToggle(toggle));
    syncToggle(toggle);
    initTips(sidebar);

    closeBtn?.addEventListener('click', close);
    overlay?.addEventListener('click',  close);

    // Fechar com Escape
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && sidebar.classList.contains('is-open')) close();
    });

    // Fechar ao redimensionar para desktop
    window.addEventListener('resize', () => {
      if (window.innerWidth >= 768) close();
    });
  }

  document.addEventListener('DOMContentLoaded', init);

  return { init };
})();
