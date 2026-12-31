/* ==========================================================================
   ALUNOS.JS — Gestão de alunos (Supabase async)
   ========================================================================== */

document.addEventListener('DOMContentLoaded', async () => {

  const { utils, storage, modals, alunoEdicao, anexo } = HT;

  /* ====== Cache local ====== */
  let allStudents     = [];
  let allClasses      = [];
  let allTeachers     = [];
  let isTeacher       = false;
  let myId            = null;
  let currentId       = null;
  let tabRecords      = [];     // frequência do aluno aberto
  let tabPayments     = [];     // pagamentos do aluno aberto

  /* ====== Helpers de busca no cache ====== */
  function findStudent(id) { return allStudents.find(s => s.id === id) || null; }
  function findClass(id)   { return allClasses.find(c => c.id === id) || null; }

  /* Professor responsável: o da turma, ou o do próprio aluno em aula individual */
  function findTeacher(s) {
    const tid = s.classId ? findClass(s.classId)?.teacherId : s.teacherId;
    return allTeachers.find(t => t.id === tid) || null;
  }
  function teacherName(s) { return findTeacher(s)?.name || 'Sem professor'; }

  /* ====== Referências DOM ====== */
  const grid        = document.getElementById('studentsGrid');
  const countEl     = document.getElementById('studentsCount');
  const searchInput = document.getElementById('studentSearch');
  const filterLevel  = document.getElementById('filterLevel');
  const filterClass  = document.getElementById('filterClass');
  const filterTeacher = document.getElementById('filterTeacher');
  const filterStatus = document.getElementById('filterStatus');

  /* ====== Carregar e Renderizar ====== */
  async function load() {
    let ctx;
    [allStudents, allClasses, allTeachers, ctx] = await Promise.all([
      storage.getStudents(),
      storage.getClasses(),
      storage.getTeachers(),
      storage.getContext(),
    ]);
    isTeacher = ctx.role === 'teacher';
    myId      = ctx.uid;
    populateClassFilter();
    populateTeacherFilter();
    render();
  }

  function getFiltered() {
    const q      = (searchInput?.value || '').toLowerCase();
    const level  = filterLevel?.value  || '';
    const cls    = filterClass?.value  || '';
    const teacher = filterTeacher?.value || '';
    const status = filterStatus?.value || 'active';

    return allStudents.filter(s => {
      const st = s.status || 'active';
      if (status === 'active'   && st !== 'active')   return false;
      if (status === 'inactive' && st !== 'inactive') return false;
      if (q     && !s.name.toLowerCase().includes(q)) return false;
      if (level && s.level   !== level) return false;
      if (cls   && s.classId !== cls)   return false;
      if (teacher && (findTeacher(s)?.id || 'none') !== teacher) return false;
      return true;
    });
  }

  function render() {
    const list = getFiltered();

    if (countEl) {
      countEl.textContent = `${list.length} aluno${list.length !== 1 ? 's' : ''}`;
    }

    const cards = list.map(s => buildCard(s)).join('');
    const emptyDesc = allStudents.length ? 'Tente ajustar os filtros'
      : isTeacher ? 'Ainda não há alunos atribuídos a você. Fale com o administrador.'
      : 'Clique em "Novo Aluno" para começar';
    const empty = `
      <div class="empty-state" id="emptyStudents">
        <i class="fa-solid fa-user-plus empty-state-icon"></i>
        <p class="empty-state-title">Nenhum aluno encontrado</p>
        <p class="empty-state-desc">${emptyDesc}</p>
        ${!allStudents.length && !isTeacher ? '<button class="btn btn--primary" id="addFirstStudentBtn"><i class="fa-solid fa-plus"></i> Cadastrar Aluno</button>' : ''}
      </div>`;

    if (grid) grid.innerHTML = list.length ? cards : empty;

    grid?.querySelectorAll('.student-card').forEach(card => {
      card.addEventListener('click', () => openDetail(card.dataset.id));
    });
    document.getElementById('addFirstStudentBtn')
      ?.addEventListener('click', () => openForm());
  }

  function getStudentSchedules(s) {
    if (s.schedules && s.schedules.length) return s.schedules;
    if (s.day) return [{ day: s.day, time: s.time, duration: s.duration || 60 }];
    return [];
  }

  function buildCard(s) {
    const cls       = s.classId ? findClass(s.classId) : null;
    const schedules = getStudentSchedules(s);

    const schedText = schedules.length
      ? schedules.map(sc => `${utils.formatDayShort(sc.day)}${sc.time ? ' ' + sc.time : ''}`).join(' · ')
      : null;

    const meta = [
      schedText
        ? `<div class="student-card-meta-item"><i class="fa-regular fa-clock"></i>${schedText}</div>` : '',
      cls
        ? `<div class="student-card-meta-item"><i class="fa-solid fa-users"></i>${cls.name}</div>`
        : '<div class="student-card-meta-item"><i class="fa-solid fa-user"></i>Individual</div>',
      s.email
        ? `<div class="student-card-meta-item"><i class="fa-regular fa-envelope"></i>${s.email}</div>` : '',
    ].filter(Boolean).join('');

    const isInactive = (s.status || 'active') === 'inactive';

    return `
      <div class="student-card${isInactive ? ' student-card--inactive' : ''}" data-id="${s.id}" role="button" tabindex="0" aria-label="Ver detalhes de ${s.name}">
        <div class="student-card-header">
          <div class="student-card-avatar">${utils.getInitials(s.name)}</div>
          <div class="student-card-info">
            <div class="student-card-name">
              ${s.name}
              ${isInactive ? '<span class="badge badge--inactive">Inativo</span>' : ''}
            </div>
            <div class="student-card-level">${utils.formatLevel(s.level)}</div>
          </div>
        </div>
        <div class="student-card-meta">${meta}</div>
        <div class="student-card-footer">
          ${utils.levelBadge(s.level)}
          <span class="text-muted text-small">${s.monthlyFee ? utils.formatCurrency(s.monthlyFee)+'/mês' : ''}</span>
        </div>
      </div>`;
  }

  /* ====== Filtros ====== */
  function populateClassFilter() {
    if (!filterClass) return;
    const current = filterClass.value;
    filterClass.innerHTML = '<option value="">Todas as turmas</option>'
      + allClasses.map(c => `<option value="${c.id}"${c.id===current?' selected':''}>${c.name}</option>`).join('');
  }

  function populateTeacherFilter() {
    if (!filterTeacher) return;
    const current = filterTeacher.value;
    filterTeacher.innerHTML = '<option value="">Todos os professores</option>'
      + allTeachers.map(t => `<option value="${t.id}">${utils.escapeHtml(t.name)}</option>`).join('')
      + '<option value="none">Sem professor</option>';
    filterTeacher.value = current;
    if (filterTeacher.selectedIndex < 0) filterTeacher.value = '';   // professor removido
  }

  searchInput?.addEventListener('input',  utils.debounce(render, 250));
  filterLevel?.addEventListener('change', render);
  filterClass?.addEventListener('change', render);
  filterTeacher?.addEventListener('change', render);
  filterStatus?.addEventListener('change', render);

  /* ====== Builder de Horários ====== */
  const DAY_OPTIONS = [
    ['monday','Segunda'], ['tuesday','Terça'], ['wednesday','Quarta'],
    ['thursday','Quinta'], ['friday','Sexta'], ['saturday','Sábado'], ['sunday','Domingo'],
  ];

  function makeDayOptions(selected) {
    return DAY_OPTIONS.map(([v, l]) =>
      `<option value="${v}"${v === selected ? ' selected' : ''}>${l}</option>`
    ).join('');
  }

  function makeScheduleEntry(sc = {}) {
    const entry = document.createElement('div');
    entry.className = 'schedule-entry';
    entry.innerHTML = `
      <div class="form-row form-row--schedule">
        <div class="form-group">
          <label class="form-label">Dia</label>
          <select class="form-select sch-day">
            <option value="">Selecione</option>
            ${makeDayOptions(sc.day)}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Horário </label>
          <input type="time" class="form-input sch-time" value="${sc.time || ''}" />
        </div>
        <div class="form-group">
          <label class="form-label">Duração (min)</label>
          <input type="number" class="form-input sch-dur" placeholder="50"
                 min="15" max="240" step="15" value="${sc.duration || ''}" />
        </div>
        <button type="button" class="btn-remove-schedule" aria-label="Remover horário">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>`;

    entry.querySelector('.btn-remove-schedule').addEventListener('click', () => {
      const all = document.querySelectorAll('#studentSchedules .schedule-entry');
      if (all.length > 1) entry.remove();
    });

    return entry;
  }

  function initStudentSchedules(schedules) {
    const container = document.getElementById('studentSchedules');
    if (!container) return;
    container.innerHTML = '';
    const list = schedules && schedules.length ? schedules : [{}];
    list.forEach(sc => container.appendChild(makeScheduleEntry(sc)));
  }

  function readStudentSchedules() {
    return Array.from(document.querySelectorAll('#studentSchedules .schedule-entry'))
      .map(entry => ({
        day:      entry.querySelector('.sch-day')?.value  || '',
        time:     entry.querySelector('.sch-time')?.value || '',
        duration: Number(entry.querySelector('.sch-dur')?.value)  || 60,
      }))
      .filter(sc => sc.day);
  }

  document.getElementById('addStudentScheduleBtn')?.addEventListener('click', () => {
    const container = document.getElementById('studentSchedules');
    if (container) container.appendChild(makeScheduleEntry());
  });

  /* ====== Modal de Formulário ====== */
  function openForm(student = null) {
    const form = document.getElementById('studentForm');
    if (!form) return;

    form.reset();
    document.getElementById('studentId').value = student?.id || '';
    document.getElementById('studentModalTitle').textContent = student ? 'Editar Aluno' : 'Novo Aluno';
    document.getElementById('deleteStudentBtn').hidden = !student;

    if (student) {
      utils.setInputValue('studentName',          student.name);
      utils.setInputValue('studentAge',           student.age);
      utils.setInputValue('studentEmail',         student.email);
      utils.setInputValue('studentPhone',         student.phone);
      utils.setInputValue('studentOrigin',        student.origin);
      utils.setInputValue('studentOccupation',    student.occupation);
      utils.setInputValue('studentLevel',         student.level);
      utils.setInputValue('studentNotes',         student.notes);
      utils.setInputValue('studentFee',           student.monthlyFee);
      utils.setInputValue('studentPayDay',        student.payDay);
      utils.setInputValue('studentContractStart', student.contractStart);
      utils.setInputValue('studentContractEnd',   student.contractEnd);
      utils.setInputValue('studentStatus',         student.status || 'active');
      populateClassSelect(student.classId);
      populateTeacherSelect(student.teacherId);
      initStudentSchedules(getStudentSchedules(student));
    } else {
      utils.setInputValue('studentStatus', 'active');
      populateClassSelect(null);
      populateTeacherSelect(null);
      initStudentSchedules([]);
    }
    syncTeacherField();

    modals.open('studentModalOverlay');
  }

  function populateClassSelect(selectedId) {
    const sel = document.getElementById('studentClass');
    if (!sel) return;
    sel.innerHTML = '<option value="">Aula individual</option>'
      + allClasses.map(c => `<option value="${c.id}"${c.id===selectedId?' selected':''}>${c.name}</option>`).join('');
  }

  function populateTeacherSelect(selectedId) {
    const sel = document.getElementById('studentTeacher');
    if (!sel) return;
    sel.innerHTML = '<option value="">Sem professor (só o admin)</option>'
      + allTeachers.map(t => `<option value="${t.id}"${t.id===selectedId?' selected':''}>${t.name}</option>`).join('');
  }

  /* Em turma, o professor vem da turma: o campo fica travado mostrando quem é */
  function syncTeacherField() {
    const sel   = document.getElementById('studentTeacher');
    const hint  = document.getElementById('studentTeacherHint');
    const clsId = utils.getInputValue('studentClass');
    if (!sel) return;
    sel.disabled = !!clsId;
    if (hint) hint.textContent = clsId
      ? `Definido pela turma: ${allTeachers.find(t => t.id === findClass(clsId)?.teacherId)?.name || 'sem professor'}.`
      : '';
  }

  document.getElementById('studentClass')?.addEventListener('change', syncTeacherField);

  /* Inativar encerra o contrato hoje (a data pode ser ajustada antes de salvar; término já
     passado é mantido). Reativar limpa o término vencido, senão o aluno não seria cobrado */
  document.getElementById('studentStatus')?.addEventListener('change', (e) => {
    const today = utils.getCurrentDate();
    const end   = utils.getInputValue('studentContractEnd');
    if (e.target.value === 'inactive') {
      if (!end || end > today) utils.setInputValue('studentContractEnd', today);
    } else if (end && end <= today) {
      const saved = findStudent(document.getElementById('studentId').value)?.contractEnd;
      utils.setInputValue('studentContractEnd', saved > today ? saved : '');
    }
  });

  document.getElementById('addStudentBtn')?.addEventListener('click', () => openForm());
  document.getElementById('studentModalCancel')?.addEventListener('click', () => modals.close('studentModalOverlay'));

  /* Salvar formulário */
  document.getElementById('studentForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const nameErr  = document.getElementById('nameError');
    const levelErr = document.getElementById('levelError');
    nameErr.textContent = levelErr.textContent = '';

    const name  = utils.getInputValue('studentName');
    const level = utils.getInputValue('studentLevel');
    let valid = true;

    if (!name)  { nameErr.textContent  = 'Informe o nome.';    valid = false; }
    if (!level) { levelErr.textContent = 'Selecione o nível.'; valid = false; }
    if (!valid) return;

    const id        = document.getElementById('studentId').value;
    const schedules = readStudentSchedules();
    const status    = utils.getInputValue('studentStatus') || 'active';

    /* Aluno que está sendo inativado agora nunca fica sem término */
    const inactivating = status === 'inactive' && findStudent(id)?.status !== 'inactive';
    const contractEnd  = utils.getInputValue('studentContractEnd')
      || (inactivating ? utils.getCurrentDate() : null);

    const saveBtn = document.getElementById('studentModalSave');
    if (saveBtn) saveBtn.classList.add('is-loading');

    try {
      await storage.saveStudent({
        id:            id || undefined,
        name,
        age:           utils.getInputValue('studentAge')           || null,
        email:         utils.getInputValue('studentEmail')         || '',
        phone:         utils.getInputValue('studentPhone')         || '',
        origin:        utils.getInputValue('studentOrigin')        || '',
        occupation:    utils.getInputValue('studentOccupation')    || '',
        status,
        classId:       utils.getInputValue('studentClass')         || null,
        teacherId:     utils.getInputValue('studentTeacher')       || null,
        level,
        schedules,
        notes:         utils.getInputValue('studentNotes')         || '',
        monthlyFee:    Number(utils.getInputValue('studentFee'))   || 0,
        payDay:        Number(utils.getInputValue('studentPayDay'))|| null,
        contractStart: utils.getInputValue('studentContractStart') || null,
        contractEnd,
      });

      modals.close('studentModalOverlay');
      utils.showToast(id ? 'Aluno atualizado!' : 'Aluno cadastrado!', 'success');
      await load();
    } catch (err) {
      utils.showToast('Erro ao salvar aluno. Tente novamente.', 'error');
      console.error(err);
    } finally {
      if (saveBtn) saveBtn.classList.remove('is-loading');
    }
  });

  /* ====== Modal de Detalhe ====== */
  function openDetail(id) {
    const s = findStudent(id);
    if (!s) return;
    currentId = id;

    const nameBtn = document.getElementById('detailStudentName');
    nameBtn.textContent = s.name;
    nameBtn.disabled    = isTeacher;      // só o admin edita o cadastro
    nameBtn.title       = isTeacher ? '' : 'Editar aluno';
    document.getElementById('detailStudentLevel').textContent = utils.formatLevel(s.level);
    const statusEl = document.getElementById('detailStudentStatus');
    if (statusEl) {
      const inactive = (s.status || 'active') === 'inactive';
      statusEl.innerHTML = inactive
        ? '<span class="badge badge--inactive">Inativo</span>'
        : '<span class="badge badge--active">Ativo</span>';
    }
    document.getElementById('detailAvatar').innerHTML =
      `<span style="font-size:1.5rem;font-weight:700;color:var(--color-primary)">${utils.getInitials(s.name)}</span>`;

    const cls = s.classId ? findClass(s.classId) : null;
    utils.setTextContent('detailEmail',         s.email  || '—');
    utils.setTextContent('detailPhone',         utils.formatPhone(s.phone));
    utils.setTextContent('detailAge',           s.age    ? `${s.age} anos` : '—');
    utils.setTextContent('detailClass',         cls?.name || 'Individual');
    utils.setTextContent('detailTeacher',       teacherName(s));
    utils.setTextContent('detailOrigin',        s.origin || '—');
    utils.setTextContent('detailOccupation',    s.occupation || '—');
    utils.setTextContent('detailLevel',         utils.formatLevel(s.level));
    utils.setTextContent('detailFee',           s.monthlyFee ? utils.formatCurrency(s.monthlyFee)+'/mês' : '—');
    utils.setTextContent('detailContractStart', utils.formatDate(s.contractStart));
    utils.setTextContent('detailContractEnd',   utils.formatDate(s.contractEnd));
    utils.setTextContent('detailNotes',         s.notes  || '—');

    // Horários
    const schedules = getStudentSchedules(s);
    const schedEl   = document.getElementById('detailSchedules');
    if (schedEl) {
      schedEl.innerHTML = schedules.length
        ? schedules.map(sc =>
            `<span class="schedule-chip">${utils.formatDay(sc.day)}${sc.time ? ' · ' + sc.time : ''}${sc.duration ? ' (' + sc.duration + ' min)' : ''}</span>`
          ).join('')
        : '<span>—</span>';
    }

    loadAttendanceTab(id);
    if (!isTeacher) loadFinanceTab(id);
    activateTab('btnTabProfile', 'tabProfile');
    modals.open('studentDetailOverlay');
  }

  /* Professor só edita o que ele mesmo lançou (o banco também garante) */
  const canEditLesson = r => !isTeacher || r.createdBy === myId;

  /* A linha toda é clicável; o botão na primeira célula serve ao teclado */
  const rowButton = (text, editable) =>
    editable ? `<button type="button" class="row-edit-btn" title="Editar">${text}</button>` : text;

  function reloadTab(loader) {
    const id = currentId;
    return () => loader(id);
  }

  async function loadAttendanceTab(studentId) {
    const records = await storage.getStudentAttendance(studentId);
    if (studentId !== currentId) return;   // outro aluno foi aberto enquanto carregava
    tabRecords = records;
    /* Aula de turma é registrada para a turma toda, na página de Frequência */
    document.getElementById('addLessonBtn').hidden = !!findStudent(studentId)?.classId;
    const present = records.filter(r => r.status === 'present').length;
    const absent  = records.filter(r => r.status !== 'present').length;
    const rate    = records.length ? Math.round((present / records.length) * 100) : 0;

    utils.setTextContent('attPresent', present);
    utils.setTextContent('attAbsent',  absent);
    utils.setTextContent('attRate',    `${rate}%`);

    const tbody = document.getElementById('attTableBody');
    if (!tbody) return;

    if (!records.length) {
      tbody.innerHTML = `<tr class="empty-row"><td colspan="3">
        <div class="empty-state empty-state--sm"><i class="fa-regular fa-calendar-xmark"></i><p>Sem registros</p></div>
      </td></tr>`;
      return;
    }

    /* Histórico completo, sem limite: a janela rola */
    tbody.innerHTML = records.map(r => `
      <tr${canEditLesson(r) ? ` class="row-edit" data-id="${r.id}"` : ''}>
        <td>${rowButton(utils.formatDate(r.date), canEditLesson(r))}</td>
        <td>${utils.statusBadge(r.status)}</td>
        <td class="text-muted text-small">${[r.lessonContent, r.notes].filter(Boolean).map(utils.escapeHtml).join('<br>') || '—'}</td>
      </tr>`).join('');
  }

  async function loadFinanceTab(studentId) {
    const payments = await storage.getStudentPayments(studentId);
    if (studentId !== currentId) return;
    tabPayments = payments;
    const paid     = payments.filter(p => p.status === 'paid').reduce((s, p) => s + Number(p.amount), 0);
    const pending  = payments.filter(p => p.status !== 'paid').reduce((s, p) => s + Number(p.amount), 0);

    utils.setTextContent('finPaid',    utils.formatCurrency(paid));
    utils.setTextContent('finPending', utils.formatCurrency(pending));

    const tbody = document.getElementById('finTableBody');
    if (!tbody) return;

    if (!payments.length) {
      tbody.innerHTML = `<tr class="empty-row"><td colspan="4">
        <div class="empty-state empty-state--sm"><i class="fa-regular fa-credit-card"></i><p>Sem pagamentos</p></div>
      </td></tr>`;
      return;
    }

    tbody.innerHTML = payments.map(p => `
      <tr class="row-edit" data-id="${p.id}">
        <td><span class="pay-ref">${rowButton(utils.formatMonthYear(p.reference), true)}${anexo.button(p)}</span></td>
        <td>${utils.formatCurrency(p.amount)}</td>
        <td>${utils.statusBadge(p.status)}</td>
        <td class="text-small text-muted">${p.paidDate ? utils.formatDate(p.paidDate) : '—'}</td>
      </tr>`).join('');
  }

  document.getElementById('attTableBody').addEventListener('click', e => {
    const record = tabRecords.find(r => r.id === e.target.closest('.row-edit')?.dataset.id);
    if (record) alunoEdicao.openLesson({
      student: findStudent(currentId), record,
      className: findClass(record.classId)?.name || 'Turma',
      onSaved: reloadTab(loadAttendanceTab),
    });
  });
  document.getElementById('addLessonBtn').addEventListener('click', () =>
    alunoEdicao.openLesson({ student: findStudent(currentId), onSaved: reloadTab(loadAttendanceTab) }));

  document.getElementById('finTableBody').addEventListener('click', e => {
    const record = tabPayments.find(p => p.id === e.target.closest('.row-edit')?.dataset.id);
    if (!record) return;
    if (e.target.closest('.action-btn--file')) anexo.open(record);
    else alunoEdicao.openPayment({ student: findStudent(currentId), record, onSaved: reloadTab(loadFinanceTab) });
  });
  document.getElementById('addPaymentBtn').addEventListener('click', () =>
    alunoEdicao.openPayment({ student: findStudent(currentId), payments: tabPayments, onSaved: reloadTab(loadFinanceTab) }));

  /* ---------- Aba: Progresso ---------- */
  /* refresh: atualiza depois de editar, sem piscar nem perder a posição da rolagem */
  async function loadProgressTab(studentId, refresh = false) {
    const body = document.getElementById('tabProgressBody');
    if (!body) return;

    if (!refresh) body.innerHTML = `<div class="empty-state empty-state--sm"><i class="fa-solid fa-rotate fa-spin"></i><p>Carregando...</p></div>`;

    try {
      const [categories, contents, records] = await Promise.all([
        storage.getProgressCategories(),
        storage.getProgressContents(),
        storage.getStudentProgressRecords(studentId),
      ]);
      if (studentId !== currentId) return;

      if (!categories.length) {
        body.innerHTML = `<div class="empty-state empty-state--sm">
          <i class="fa-solid fa-book-open"></i>
          <p>Nenhum conteúdo cadastrado no currículo.</p>
          <p style="font-size:.8rem;color:var(--text-muted);margin-top:4px">Acesse a página de Progresso para importar ou criar conteúdos.</p>
        </div>`;
        return;
      }

      /* Do mais recente para o mais antigo; no mesmo dia, vale o último lançado */
      const recordsOf = contentId => records
        .filter(r => r.contentId === contentId)
        .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));
      const getLatest = contentId => recordsOf(contentId)[0] || null;

      const STATUS_LABEL = { realizado: 'Realizado', dispensado: 'Dispensado', nao_realizado: 'Não Realizado', nao_registrado: 'Registrar' };
      const STATUS_ICON  = { realizado: 'fa-circle-check', dispensado: 'fa-forward', nao_realizado: 'fa-circle-xmark', nao_registrado: 'fa-plus' };

      /* Só conta os conteúdos do nível atual do aluno */
      const prog = utils.levelProgress(findStudent(studentId)?.level, categories, contents, getLatest);

      let html = `
        <div class="prog-bar-wrap" style="margin: 16px 0 6px 0"><div class="prog-bar-fill" style="width:${prog.pct}%"></div></div>
        <div class="prog-bar-label" style="margin-bottom:14px">${prog.label}</div>`;

      categories.forEach(cat => {
        const items = contents.filter(c => c.categoryId === cat.id);
        if (!items.length) return;

        const doneInCat = items.filter(i => getLatest(i.id)?.status === 'realizado').length;

        html += `<div class="prog-category-section">
          <div class="prog-category-header">
            <span>${cat.name}</span>
            <span class="prog-category-count">${doneInCat}/${items.length}</span>
          </div>
          <div class="prog-category-items">`;

        items.forEach(item => {
          const latest = getLatest(item.id);
          const status = latest?.status || 'nao_registrado';
          html += `<div class="prog-item-row">
            <div class="prog-item-info">
              <span class="prog-item-title">${item.title}</span>
              ${latest?.date ? `<span class="prog-item-date">${utils.formatDate(latest.date)}${latest.notes ? ' · ' + latest.notes : ''}</span>` : ''}
            </div>
            <button type="button" class="prog-badge prog-badge--${status}" data-content-id="${item.id}" title="Editar progresso">
              <i class="fa-solid ${STATUS_ICON[status]}"></i> ${STATUS_LABEL[status]}
            </button>
          </div>`;
        });

        html += `</div></div>`;
      });

      body.innerHTML = html;
      body.querySelectorAll('.prog-badge').forEach(btn => btn.addEventListener('click', () =>
        alunoEdicao.openProgress({
          student: findStudent(studentId),
          content: contents.find(c => c.id === btn.dataset.contentId),
          records: recordsOf(btn.dataset.contentId),
          onSaved: () => loadProgressTab(studentId, true),
        })));
    } catch (err) {
      body.innerHTML = `<div class="empty-state empty-state--sm"><i class="fa-solid fa-triangle-exclamation"></i><p>Erro ao carregar progresso.</p></div>`;
      console.error(err);
    }
  }

  /* ---------- Tabs ---------- */
  function activateTab(btnId, panelId) {
    document.querySelectorAll('#studentDetailModal .tab').forEach(t => {
      t.classList.remove('tab--active');
      t.setAttribute('aria-selected', 'false');
    });
    document.querySelectorAll('#studentDetailModal .tab-panel').forEach(p => { p.hidden = true; });
    const btn   = document.getElementById(btnId);
    const panel = document.getElementById(panelId);
    if (btn)   { btn.classList.add('tab--active'); btn.setAttribute('aria-selected', 'true'); }
    if (panel) { panel.hidden = false; }
  }

  document.getElementById('btnTabProfile')    ?.addEventListener('click', () => activateTab('btnTabProfile',    'tabProfile'));
  document.getElementById('btnTabAttendance') ?.addEventListener('click', () => {
    activateTab('btnTabAttendance', 'tabAttendance');
    if (currentId) loadAttendanceTab(currentId);
  });
  document.getElementById('btnTabFinance')    ?.addEventListener('click', () => {
    activateTab('btnTabFinance', 'tabFinance');
    if (currentId) loadFinanceTab(currentId);
  });
  document.getElementById('btnTabProgress')   ?.addEventListener('click', () => {
    activateTab('btnTabProgress', 'tabProgress');
    if (currentId) loadProgressTab(currentId);
  });

  /* ---------- Editar / Excluir ---------- */
  /* A foto (iniciais) e o nome abrem a edição; o nome é o botão para o teclado */
  document.getElementById('detailStudentHeader').addEventListener('click', () => {
    if (isTeacher) return;
    modals.close('studentDetailOverlay');
    openForm(findStudent(currentId));
  });

  document.getElementById('deleteStudentBtn').addEventListener('click', () => {
    const s = findStudent(document.getElementById('studentId').value);
    if (!s) return;
    alunoEdicao.askDelete(
      `Tem certeza que deseja excluir "${s.name}"? Todos os registros de frequência e pagamentos deste aluno também serão removidos. Esta ação não pode ser desfeita.`,
      async () => {
        await storage.deleteStudent(s.id);
        modals.close('studentModalOverlay');
        utils.showToast('Aluno excluído.', 'warning');
        await load();
      });
  });

  /* ====== Init ====== */
  await load();
});
