/* ==========================================================================
   PERFIL.JS — Página "Meu perfil": foto, dados, aparência, acesso e sair.
   Cada linha abre o próprio formulário e grava só o que mudou.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', async () => {

  const $ = (id) => document.getElementById(id);
  const { showToast, formatPhone } = HT.utils;
  const MIN_PASS  = 6;
  const MAX_PHOTO = 15 * 1024 * 1024;
  const EMAIL     = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  let profile = null;
  let user    = null;

  /* Erro que aponta o campo a corrigir */
  class FieldError extends Error {
    constructor(message, field) { super(message); this.field = field; }
  }

  /* ====== Aparência e sair: não dependem dos dados ====== */
  document.querySelectorAll('input[name="theme"]').forEach(input => {
    input.checked = input.value === HT.theme.getTheme();
    input.addEventListener('change', () => HT.theme.applyTheme(input.value));
  });

  $('logoutRow').addEventListener('click', () => {
    $('logoutRow').disabled = true;
    $('logoutRow').querySelector('.pf-row-label').textContent = 'Saindo…';
    HT.auth.logout();
  });

  /* ====== Dados ====== */
  function render() {
    $('pfName').textContent       = profile.name || 'Minha conta';
    $('pfEmail').textContent      = user.email || '';
    $('nameValue').textContent    = profile.name  || 'Não informado';
    $('contactValue').textContent = profile.email || 'Não informado';
    $('phoneValue').textContent   = profile.phone ? formatPhone(profile.phone) : 'Não informado';
    $('loginValue').textContent   = user.email || '';
    $('passUser').value           = user.email || '';

    const since = new Date(user.created_at);
    if (!isNaN(since)) {
      $('pfSince').textContent =
        `No sistema desde ${since.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}`;
    }
  }

  /* ====== Linhas que abrem um formulário ====== */
  function setupForm(id, { fill, save }) {
    const row    = $(`${id}Row`);
    const form   = $(`${id}Form`);
    const error  = form.querySelector('.pf-form-error');
    const submit = form.querySelector('[type="submit"]');
    const inputs = [...form.querySelectorAll('.form-input')];
    const cancel = form.querySelector('[data-cancel]');

    function clearErrors() {
      error.hidden = true;
      inputs.forEach(i => i.removeAttribute('aria-invalid'));
    }

    function toggle(open) {
      form.reset();
      clearErrors();
      if (open) fill?.();
      form.hidden = !open;
      row.setAttribute('aria-expanded', String(open));
      (open ? inputs[0] : row).focus();
    }

    row.addEventListener('click', () => { if (!submit.disabled) toggle(form.hidden); });
    cancel.addEventListener('click', () => toggle(false));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      clearErrors();
      submit.disabled = cancel.disabled = true;
      submit.classList.add('is-loading');
      try {
        const message = await save();
        render();
        toggle(false);
        showToast(message, 'success');
      } catch (err) {
        if (!(err instanceof FieldError)) console.error(err);
        error.textContent = err instanceof FieldError ? err.message : 'Não foi possível salvar. Tente novamente.';
        error.hidden = false;
        if (err.field) {
          $(err.field).setAttribute('aria-invalid', 'true');
          $(err.field).focus();
        }
      } finally {
        submit.disabled = cancel.disabled = false;
        submit.classList.remove('is-loading');
      }
    });
  }

  function validEmail(id) {
    const email = $(id).value.trim();
    if (!EMAIL.test(email)) throw new FieldError('Informe um e-mail válido.', id);
    return email;
  }

  /* Confere a senha atual com um novo login */
  async function checkPassword(field) {
    const password = $(field).value;
    if (!password) throw new FieldError('Informe a senha atual.', field);
    const { error } = await HT.supabase.auth.signInWithPassword({ email: user.email, password });
    if (!error) return;
    if (/invalid login credentials/i.test(error.message)) throw new FieldError('Senha atual incorreta.', field);
    throw error.status === 429 ? new FieldError('Muitas tentativas. Aguarde alguns minutos.', field) : error;
  }

  /* Erros conhecidos do Supabase ao trocar e-mail ou senha */
  function authError(error, field) {
    const known = {
      same_password: 'A nova senha precisa ser diferente da atual.',
      weak_password: 'Essa senha é fraca. Escolha uma mais longa ou menos comum.',
      email_exists:  'Este e-mail já está em uso.',
      email_address_invalid:      'Informe um e-mail válido.',
      over_email_send_rate_limit: 'Muitas tentativas. Aguarde alguns minutos.',
      over_request_rate_limit:    'Muitas tentativas. Aguarde alguns minutos.',
    }[error.code];
    return known ? new FieldError(known, field) : error;
  }

  function setupForms() {
    setupForm('name', {
      fill: () => { $('nameInput').value = profile.name; },
      save: async () => {
        const name = $('nameInput').value.trim();
        if (!name) throw new FieldError('Informe o nome.', 'nameInput');
        await HT.storage.updateProfile({ name });
        profile.name = name;
        if (!profile.photo) renderPhoto();
        HT.profile.updateSidebar();
        return 'Nome atualizado.';
      },
    });

    setupForm('contact', {
      fill: () => { $('contactInput').value = profile.email; },
      save: async () => {
        const email = validEmail('contactInput');
        await HT.storage.updateProfile({ email });
        profile.email = email;
        return 'E-mail de contato atualizado.';
      },
    });

    setupForm('phone', {
      fill: () => { $('phoneInput').value = profile.phone; },
      save: async () => {
        const phone = $('phoneInput').value.trim();
        await HT.storage.updateProfile({ phone: phone || null });
        profile.phone = phone;
        return phone ? 'Telefone atualizado.' : 'Telefone removido.';
      },
    });

    setupForm('login', {
      save: async () => {
        const email = validEmail('loginInput');
        if (email.toLowerCase() === user.email.toLowerCase()) {
          throw new FieldError('Este já é o seu e-mail de login.', 'loginInput');
        }
        await checkPassword('loginPass');
        const { data, error } = await HT.supabase.auth.updateUser({ email });
        if (error) throw authError(error, 'loginInput');
        if (data?.user) user = data.user;
        return 'Confirme a troca pelo link que enviamos por e-mail.';
      },
    });

    setupForm('pass', {
      fill: () => showPasswords(false),
      save: async () => {
        const next = $('passNew').value;
        if (!$('passCurrent').value)          throw new FieldError('Informe a senha atual.', 'passCurrent');
        if (next.length < MIN_PASS)           throw new FieldError(`A nova senha precisa de pelo menos ${MIN_PASS} caracteres.`, 'passNew');
        if (next !== $('passConfirm').value)  throw new FieldError('A confirmação não é igual à nova senha.', 'passConfirm');
        await checkPassword('passCurrent');
        const { error } = await HT.supabase.auth.updateUser({ password: next });
        if (error) throw authError(error, 'passNew');
        return 'Senha alterada. Use a nova senha no próximo acesso.';
      },
    });

    $('passShow').addEventListener('change', (e) => showPasswords(e.target.checked));
  }

  function showPasswords(visible) {
    ['passCurrent', 'passNew', 'passConfirm'].forEach(id => { $(id).type = visible ? 'text' : 'password'; });
  }

  /* ====== Foto ====== */
  let preview = null;   // foto escolhida, ainda não salva

  function renderPhoto() {
    const src = preview || profile.photo;
    const box = $('pfAvatar');
    box.textContent = src ? '' : HT.profile.getInitials(profile.name);
    if (src) {
      const img = new Image();
      img.alt = '';
      img.src = src;
      box.append(img);
    }
    $('pfPhoto').setAttribute('aria-label', profile.photo ? 'Alterar foto de perfil' : 'Escolher foto de perfil');
    $('pfPhotoActions').hidden = !preview;
  }

  /* Recorta em quadrado, a partir do centro, e reduz para 240 × 240 */
  async function squarePhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const side   = Math.min(img.naturalWidth, img.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 240;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';   // fundo de imagens transparentes
      ctx.fillRect(0, 0, 240, 240);
      ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 240, 240);
      return canvas.toDataURL('image/jpeg', .85);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function savePhoto(photo, message) {
    const buttons = [$('pfPhoto'), $('pfPhotoSave'), $('pfPhotoCancel')];
    buttons.forEach(b => { b.disabled = true; });
    $('pfPhotoSave').classList.add('is-loading');
    try {
      await HT.storage.updateProfile({ photo });
      profile.photo = photo;
      preview = null;
      HT.profile.updateSidebar();
      showToast(message, 'success');
    } catch (err) {
      console.error(err);
      showToast('Não foi possível salvar a foto. Tente novamente.', 'error');
    }
    buttons.forEach(b => { b.disabled = false; });
    $('pfPhotoSave').classList.remove('is-loading');
    renderPhoto();
    $(preview ? 'pfPhotoSave' : 'pfPhoto').focus();
  }

  function setupPhoto() {
    const input = $('pfPhotoInput');

    /* Sem foto (ou com uma prévia aberta) já abre a escolha do arquivo */
    $('pfPhoto').addEventListener('click', () => {
      if (preview || !profile.photo) { input.click(); return; }
      HT.menu.toggle($('pfPhoto'), {
        change: () => input.click(),
        remove: () => savePhoto(null, 'Foto removida.'),
      });
    });

    input.addEventListener('change', async () => {
      const file = input.files[0];
      input.value = '';
      if (!file) return;
      if (file.size > MAX_PHOTO) { showToast('Imagem muito grande. O máximo é 15 MB.', 'error'); return; }
      try {
        preview = await squarePhoto(file);
      } catch {
        showToast('Não foi possível abrir essa imagem. Tente outra, em JPG ou PNG.', 'error');
        return;
      }
      renderPhoto();
      $('pfPhotoSave').focus();
    });

    $('pfPhotoSave').addEventListener('click', () => savePhoto(preview, 'Foto de perfil atualizada.'));
    $('pfPhotoCancel').addEventListener('click', () => { preview = null; renderPhoto(); $('pfPhoto').focus(); });
    $('pfPhoto').disabled = false;
  }

  /* ====== Início ====== */
  const editRows = document.querySelectorAll('.pf-row[aria-controls]');
  editRows.forEach(r => { r.disabled = true; });
  if (!await HT.auth.isAuthenticated()) return;   // o auth.js leva ao login

  try {
    [profile, user] = await Promise.all([HT.storage.getProfile(), HT.auth.getUser()]);
    if (!profile || !user) throw new Error('Perfil não encontrado.');
  } catch (err) {
    console.error(err);
    $('pfName').textContent = 'Minha conta';
    $('pfLoadError').textContent = 'Não foi possível carregar os seus dados. Atualize a página para tentar de novo.';
    $('pfLoadError').hidden = false;
    return;
  }

  render();
  renderPhoto();
  setupForms();
  setupPhoto();
  editRows.forEach(r => { r.disabled = false; });
});
