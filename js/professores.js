/* ==========================================================================
   PROFESSORES.JS — Convites, ficha, valor por aula e acesso dos professores (somente admin)
   ========================================================================== */

document.addEventListener('DOMContentLoaded', async () => {

  const { utils, storage, modals } = HT;

  /* ====== Cache local ====== */
  let teachers        = [];
  let allClasses      = [];
  let allStudents     = [];
  let allRates        = [];
  let details         = new Map();   // ficha de cada professor
  let rateTeacherId   = null;
  let infoTeacherId   = null;
  let pendingRemoveId = null;

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const grid    = document.getElementById('teachersGrid');
  const countEl = document.getElementById('teachersCount');

  /* ====== Carregar ====== */
  async function load() {
    try {
      const [res, classes, students, rates, info] = await Promise.all([
        storage.manageTeachers('list'),
        storage.getClasses(),
        storage.getStudents(),
        storage.getTeacherRates(),
        storage.getTeacherDetails(),
      ]);
      teachers    = res.teachers || [];
      allClasses  = classes;
      allStudents = students;
      allRates    = rates;
      details     = info;
      render();
    } catch (err) {
      if (grid) grid.innerHTML = `<div class="empty-state">
        <i class="fa-solid fa-triangle-exclamation empty-state-icon"></i>
        <p class="empty-state-title">Não foi possível carregar os professores</p>
        <p class="empty-state-desc">${err.message}</p>
      </div>`;
      console.error(err);
    }
  }

  /* Turmas do professor + alunos dele (das turmas e das aulas individuais) */
  function teacherLoad(tid) {
    const classes   = allClasses.filter(c => c.teacherId === tid);
    const classIds  = new Set(classes.map(c => c.id));
    const students  = allStudents.filter(s =>
      (s.status || 'active') === 'active' && (s.classId ? classIds.has(s.classId) : s.teacherId === tid));
    return { classes: classes.length, students: students.length };
  }

  /* Valor em vigor hoje e, se houver, o próximo já marcado */
  function rateText(tid) {
    const now = HT.payouts.rateAt(allRates, tid, utils.getCurrentDate());
    if (now === null) return 'Valor por aula não definido';
    const next = allRates.find(r => r.teacherId === tid && r.validFrom > utils.getCurrentDate());
    return `${utils.formatCurrency(now)} por aula`
      + (next && next.amount !== now ? ` (${utils.formatCurrency(next.amount)} a partir de ${utils.formatDate(next.validFrom)})` : '');
  }

  function render() {
    if (countEl) countEl.textContent = `${teachers.length} professor${teachers.length !== 1 ? 'es' : ''}`;
    if (!grid) return;

    if (!teachers.length) {
      grid.innerHTML = `<div class="empty-state">
        <i class="fa-solid fa-chalkboard-user empty-state-icon"></i>
        <p class="empty-state-title">Nenhum professor convidado</p>
        <p class="empty-state-desc">Clique em "Convidar Professor" para dar acesso a alguém da equipe</p>
        <button class="btn btn--primary" id="inviteFirstBtn"><i class="fa-solid fa-paper-plane"></i> Convidar Professor</button>
      </div>`;
      document.getElementById('inviteFirstBtn')?.addEventListener('click', openInvite);
      return;
    }

    grid.innerHTML = teachers.map(t => {
      const load = teacherLoad(t.id);
      const status = t.pending
        ? '<span class="badge badge--pending">Convite pendente</span>'
        : '<span class="badge badge--active">Ativo</span>';
      const lastSeen = t.lastSignIn
        ? `Último acesso: ${utils.formatDate(utils.toLocalDate(t.lastSignIn))}`
        : `Convidado em ${t.invitedAt ? utils.formatDate(utils.toLocalDate(t.invitedAt)) : '—'}`;

      return `
        <div class="student-card teacher-card" data-id="${t.id}">
          <div class="student-card-header">
            <div class="student-card-avatar">${utils.escapeHtml(utils.getInitials(t.name || t.email))}</div>
            <div class="student-card-info">
              <div class="student-card-name">${utils.escapeHtml(t.name || '—')}</div>
              <div class="student-card-level teacher-card-email">${utils.escapeHtml(details.get(t.id)?.email || t.email)}</div>
            </div>
          </div>
          <div class="student-card-meta">
            <div class="student-card-meta-item"><i class="fa-solid fa-users"></i>${load.classes} turma${load.classes !== 1 ? 's' : ''}</div>
            <div class="student-card-meta-item"><i class="fa-solid fa-user-graduate"></i>${load.students} aluno${load.students !== 1 ? 's' : ''} ativo${load.students !== 1 ? 's' : ''}</div>
            <div class="student-card-meta-item"><i class="fa-solid fa-money-bill-wave"></i>${rateText(t.id)}</div>
            <div class="student-card-meta-item"><i class="fa-regular fa-clock"></i>${lastSeen}</div>
          </div>
          <div class="student-card-footer">
            ${status}
            ${HT.menu.button(t.name || t.email)}
          </div>
        </div>`;
    }).join('');

    grid.querySelectorAll('[data-action="menu"]').forEach(btn =>
      btn.addEventListener('click', () => openMenu(btn)));
  }

  /* ====== Menu do professor ====== */
  function openMenu(btn) {
    const t = teachers.find(x => x.id === btn.closest('.student-card').dataset.id);
    HT.menu.toggle(btn, {
      info:   () => openInfo(t),
      rate:   () => openRate(t.id),
      ...(t.pending ? { resend: () => resend(t) } : {}),
      remove: () => confirmRemove(t.id),
    });
  }

  /* ====== Ficha do professor ====== */
  const INFO_FIELDS = {
    phone: 'infoPhone', birthDate: 'infoBirthDate', address: 'infoAddress', pixKey: 'infoPixKey', notes: 'infoNotes',
  };

  function openInfo(t) {
    const d = details.get(t.id) || {};
    infoTeacherId = t.id;
    ['infoNameError', 'infoEmailError', 'infoBirthDateError'].forEach(id => utils.setTextContent(id, ''));
    utils.setInputValue('infoName',  t.name);
    utils.setInputValue('infoEmail', d.email || t.email);
    Object.entries(INFO_FIELDS).forEach(([key, id]) => utils.setInputValue(id, d[key]));
    document.getElementById('infoBirthDate').max = utils.getCurrentDate();
    utils.setTextContent('infoEmailHint', `Só para contato. O login continua sendo ${t.email}.`);
    modals.open('infoModalOverlay');
  }

  document.getElementById('infoCancel')?.addEventListener('click', () => modals.close('infoModalOverlay'));

  document.getElementById('infoForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const t     = teachers.find(x => x.id === infoTeacherId);
    const name  = utils.getInputValue('infoName');
    const email = utils.getInputValue('infoEmail').toLowerCase();
    const data  = Object.fromEntries(Object.entries(INFO_FIELDS).map(([key, id]) => [key, utils.getInputValue(id)]));

    const errors = {
      infoNameError:      name ? '' : 'Informe o nome.',
      infoEmailError:     !email || EMAIL_RE.test(email) ? '' : 'E-mail inválido.',
      infoBirthDateError: document.getElementById('infoBirthDate').validity.valid ? '' : 'Confira a data.',
    };
    Object.entries(errors).forEach(([id, text]) => utils.setTextContent(id, text));
    if (Object.values(errors).some(Boolean)) return;

    const btn = document.getElementById('infoSave');
    btn.classList.add('is-loading');
    try {
      /* Igual ao login: não guarda cópia */
      await storage.saveTeacherDetails(t.id, { ...data, name, email: email === t.email.toLowerCase() ? '' : email });
      t.name  = name;
      details = await storage.getTeacherDetails();
      modals.close('infoModalOverlay');
      utils.showToast('Informações salvas!', 'success');
      render();
    } catch (err) {
      utils.showToast('Erro ao salvar as informações. Tente novamente.', 'error');
      console.error(err);
    } finally {
      btn.classList.remove('is-loading');
    }
  });

  /* ====== Convidar ====== */
  function openInvite() {
    document.getElementById('inviteForm').reset();
    document.getElementById('teacherNameError').textContent  = '';
    document.getElementById('teacherEmailError').textContent = '';
    modals.open('inviteModalOverlay');
    setTimeout(() => document.getElementById('teacherName')?.focus(), 50);
  }

  document.getElementById('inviteTeacherBtn')?.addEventListener('click', openInvite);
  document.getElementById('inviteCancel')?.addEventListener('click',     () => modals.close('inviteModalOverlay'));
  document.getElementById('inviteModalClose')?.addEventListener('click', () => modals.close('inviteModalOverlay'));

  document.getElementById('inviteForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nameErr  = document.getElementById('teacherNameError');
    const emailErr = document.getElementById('teacherEmailError');
    nameErr.textContent = emailErr.textContent = '';

    const name  = utils.getInputValue('teacherName');
    const email = utils.getInputValue('teacherEmail').toLowerCase();
    let valid = true;
    if (!name) { nameErr.textContent = 'Informe o nome.'; valid = false; }
    if (!EMAIL_RE.test(email)) { emailErr.textContent = 'E-mail inválido.'; valid = false; }
    if (!valid) return;

    const btn = document.getElementById('inviteSend');
    btn.classList.add('is-loading');
    try {
      await storage.manageTeachers('invite', { name, email, redirectTo: HT.auth.ROOT + 'index.html' });
      modals.close('inviteModalOverlay');
      utils.showToast(`Convite enviado para ${email}!`, 'success');
      await load();
    } catch (err) {
      emailErr.textContent = err.message;
    } finally {
      btn.classList.remove('is-loading');
    }
  });

  /* ====== Valor por aula ====== */
  function tomorrow() {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return utils.toLocalDate(d);
  }

  function openRate(tid) {
    const t = teachers.find(x => x.id === tid);
    if (!t) return;
    rateTeacherId = tid;
    document.getElementById('rateForm').reset();
    document.getElementById('rateAmountError').textContent = '';
    document.getElementById('rateFromError').textContent   = '';
    document.getElementById('rateTeacherName').textContent = t.name || t.email;
    renderRateHistory();
    modals.open('rateModalOverlay');
    setTimeout(() => document.getElementById('rateAmount')?.focus(), 300);
  }

  /* O primeiro valor vale para tudo; os seguintes, só da data escolhida em diante */
  function renderRateHistory() {
    const own   = allRates.filter(r => r.teacherId === rateTeacherId);
    const today = utils.getCurrentDate();
    const now   = own.filter(r => r.validFrom <= today).pop() || own[0];

    document.getElementById('rateFromGroup').hidden = !own.length;
    document.getElementById('rateFrom').min   = today;
    document.getElementById('rateFrom').value = tomorrow();
    document.getElementById('rateHint').textContent = own.length
      ? 'As aulas anteriores a essa data continuam com o valor antigo.'
      : 'O primeiro valor vale também para as aulas que o professor já deu.';

    document.getElementById('rateHistoryGroup').hidden = !own.length;
    const list = document.getElementById('rateHistory');
    list.innerHTML = own.map((r, i) => `
      <div class="payment-record">
        <span class="payment-record-ref">${i ? `A partir de ${utils.formatDate(r.validFrom)}` : 'Valor inicial'}</span>
        <span class="payment-record-amount">${utils.formatCurrency(r.amount)}</span>
        ${r === now ? '<span class="badge badge--active">Em vigor</span>' : r.validFrom > today ? '<span class="badge badge--pending">Agendado</span>' : ''}
        <div class="payment-record-actions">
          <button type="button" class="action-btn action-btn--delete" data-id="${r.id}" title="Excluir valor" aria-label="Excluir o valor de ${utils.formatCurrency(r.amount)}">
            <i class="fa-solid fa-trash"></i></button>
        </div>
      </div>`).reverse().join('');
    list.querySelectorAll('.action-btn--delete').forEach(btn =>
      btn.addEventListener('click', () => removeRate(btn)));
  }

  /* Dois cliques: excluir um valor muda o preço das aulas que usavam ele */
  async function removeRate(btn) {
    if (!btn.dataset.armed) {
      btn.dataset.armed = '1';
      btn.closest('.payment-record').querySelector('.payment-record-ref').textContent =
        'Clique de novo para excluir. As aulas desse período serão recalculadas.';
      return;
    }
    btn.disabled = true;
    try {
      await storage.deleteTeacherRate(btn.dataset.id);
      allRates = await storage.getTeacherRates();
      utils.showToast('Valor excluído.', 'warning');
    } catch (err) {
      utils.showToast('Erro ao excluir o valor.', 'error');
      console.error(err);
    }
    renderRateHistory();
    render();
  }

  document.getElementById('rateCancel')?.addEventListener('click', () => modals.close('rateModalOverlay'));

  document.getElementById('rateForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const amount    = utils.getInputValue('rateAmount');
    const first     = !allRates.some(r => r.teacherId === rateTeacherId);
    const validFrom = first ? utils.getCurrentDate() : utils.getInputValue('rateFrom');
    const amountErr = document.getElementById('rateAmountError');
    const fromErr   = document.getElementById('rateFromError');
    amountErr.textContent = !(Number(amount) > 0) ? 'Informe o valor.' : '';
    fromErr.textContent   = validFrom < utils.getCurrentDate() ? 'Escolha hoje ou uma data futura.' : '';
    if (amountErr.textContent || fromErr.textContent) return;

    const t   = teachers.find(x => x.id === rateTeacherId);
    const btn = document.getElementById('rateSave');
    btn.classList.add('is-loading');
    try {
      await storage.saveTeacherRate({
        teacherId: t.id, teacherName: t.name || t.email, amount: Number(amount), validFrom,
      });
      allRates = await storage.getTeacherRates();
      modals.close('rateModalOverlay');
      utils.showToast('Valor por aula salvo!', 'success');
      render();
    } catch (err) {
      utils.showToast('Erro ao salvar o valor. Tente novamente.', 'error');
      console.error(err);
    } finally {
      btn.classList.remove('is-loading');
    }
  });

  /* ====== Reenviar convite ====== */
  async function resend(t) {
    try {
      await storage.manageTeachers('resend', { email: t.email, redirectTo: HT.auth.ROOT + 'index.html' });
      utils.showToast('Convite reenviado!', 'success');
    } catch (err) {
      utils.showToast(err.message, 'error');
    }
  }

  /* ====== Remover acesso ====== */
  function confirmRemove(id) {
    const t = teachers.find(x => x.id === id);
    if (!t) return;
    pendingRemoveId = id;
    document.getElementById('removeConfirmDesc').textContent =
      `Remover o acesso de "${t.name || t.email}"? A conta e as informações pessoais dele (inclusive a chave PIX) serão apagadas, e as turmas e alunos dele ficarão sem professor. ` +
      'As frequências que ele registrou e os repasses dele continuam no sistema.';
    modals.open('removeConfirmOverlay');
  }

  document.getElementById('removeCancel')?.addEventListener('click', () => {
    pendingRemoveId = null;
    modals.close('removeConfirmOverlay');
  });

  document.getElementById('removeConfirm')?.addEventListener('click', async () => {
    if (!pendingRemoveId) return;
    const btn = document.getElementById('removeConfirm');
    btn.classList.add('is-loading');
    try {
      await storage.manageTeachers('remove', { id: pendingRemoveId });
      modals.close('removeConfirmOverlay');
      utils.showToast('Acesso removido.', 'warning');
      pendingRemoveId = null;
      await load();
    } catch (err) {
      utils.showToast(err.message, 'error');
    } finally {
      btn.classList.remove('is-loading');
    }
  });

  /* ====== Init ====== */
  await load();
});
