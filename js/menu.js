/* ==========================================================================
   MENU.JS — Menu de três pontos dos cards
   Um só menu por página (#itemMenu), na camada superior (popover): não é cortado
   pelo card e já fecha com Esc ou clique fora. Cada botão dele tem um data-action.
   ========================================================================== */

window.HT = window.HT || {};

HT.menu = (() => {

  let menu;
  let menuBtn = null;    // botão que abriu o menu
  let actions = null;    // { nome do data-action: função } do item
  let closing = false;   // clique no mesmo botão com o menu aberto: só fecha

  const isOpen = () => menu.matches(':popover-open');

  /* HTML do botão de três pontos */
  function button(name) {
    return `
      <button class="action-btn mat-menu-btn" data-action="menu" aria-expanded="false" aria-label="Opções de ${HT.utils.escapeHtml(name)}"><i class="fa-solid fa-ellipsis-vertical"></i></button>`;
  }

  /* Abre ao lado do botão, só com as opções que existem em itemActions */
  function toggle(btn, itemActions) {
    if (closing) { closing = false; return; }
    menuBtn = btn;
    actions = itemActions;
    menu.querySelectorAll('[data-action]').forEach(b => { b.hidden = !actions[b.dataset.action]; });
    menu.showPopover();
    btn.setAttribute('aria-expanded', 'true');
    /* Alinhado à direita do botão; sobe se não couber embaixo */
    const b = btn.getBoundingClientRect();
    const below = b.bottom + 4;
    menu.style.left = `${Math.max(8, b.right - menu.offsetWidth)}px`;
    menu.style.top  = `${below + menu.offsetHeight > innerHeight - 8 ? b.top - 4 - menu.offsetHeight : below}px`;
    menu.querySelector('button:not([hidden])').focus({ preventScroll: true });
  }

  document.addEventListener('DOMContentLoaded', () => {
    menu = document.getElementById('itemMenu');

    document.addEventListener('pointerdown', (e) => {
      closing = isOpen() && !!menuBtn?.contains(e.target);
    });

    menu.addEventListener('beforetoggle', (e) => {
      if (e.newState === 'closed') menuBtn?.setAttribute('aria-expanded', 'false');
    });

    menu.addEventListener('click', (e) => {
      const action = e.target.closest('[data-action]')?.dataset.action;
      if (!action) return;
      menu.hidePopover();
      actions[action]();
    });

    /* O menu não acompanha a página */
    ['scroll', 'resize'].forEach(type =>
      window.addEventListener(type, () => { if (isOpen()) menu.hidePopover(); }, { capture: true, passive: true }));
  });

  return { button, toggle };
})();
