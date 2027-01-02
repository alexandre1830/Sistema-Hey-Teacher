/* ==========================================================================
   THEME.JS — Tema claro / escuro. A escolha fica na página de perfil e é
   aplicada no <head> de cada página, antes de ela aparecer.
   ========================================================================== */

window.HT = window.HT || {};

HT.theme = (() => {

  const KEY = 'ht_theme';

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem(KEY, theme); } catch { /* storage indisponível */ }
  }

  function getTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  return { applyTheme, getTheme };

})();
