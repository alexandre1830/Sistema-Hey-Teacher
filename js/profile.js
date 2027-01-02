/* ==========================================================================
   PROFILE.JS — Foto e nome do usuário no menu lateral (a edição fica em js/perfil.js)
   ========================================================================== */

window.HT = window.HT || {};

HT.profile = (() => {

  /* ====== Sidebar ====== */
  async function updateSidebar() {
    try {
      const profile     = await HT.storage.getProfile();
      const nameEl      = document.getElementById('sidebarUserName');
      const initialsEl  = document.querySelector('#sidebarAvatar .user-avatar-initials');
      const avatarEl    = document.getElementById('sidebarAvatar');

      if (nameEl)     nameEl.textContent     = profile?.name || 'Professor';
      if (initialsEl) initialsEl.textContent = getInitials(profile?.name || '');

      if (avatarEl) {
        if (profile?.photo) {
          avatarEl.style.backgroundImage    = `url(${profile.photo})`;
          avatarEl.style.backgroundSize     = 'cover';
          avatarEl.style.backgroundPosition = 'center';
          if (initialsEl) initialsEl.style.opacity = '0';
        } else {
          avatarEl.style.backgroundImage = '';
          if (initialsEl) initialsEl.style.opacity = '';
        }
      }
    } catch { /* silencioso */ }
  }

  function getInitials(name) {
    if (!name) return 'P';
    return name.trim().split(/\s+/).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  }

  document.addEventListener('DOMContentLoaded', updateSidebar);

  return { updateSidebar, getInitials };

})();
