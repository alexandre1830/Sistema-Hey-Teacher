/* ==========================================================================
   FREQUENCIA.JS — Controle de frequência (Supabase async)
   ========================================================================== */

document.addEventListener('DOMContentLoaded', async () => {

  const { utils, storage, modals } = HT;

  /* ====== Cache local ====== */
  let allAttendance  = [];
  let allStudents    = [];
  let allClasses     = [];
  let allTeachers    = [];   // só o admin recebe a lista
  let allProgCats    = [];
  let allProgConts   = [];
  let ctx            = { uid: null, role: null };

  /* Professor só edita/exclui o que ele mesmo lançou (o banco também garante) */
  const canEdit = r => ctx.role === 'admin' || r.createdBy === ctx.uid;

  /* ====== Helpers de busca no cache ====== */
  function findStudent(id) { return allStudents.find(s => s.id === id) || null; }
  function findClass(id)   { return allClasses.find(c => c.id === id) || null; }

  /* ====== Estado ====== */
  const PAGE_SIZE       = 15;
  let   currentPage     = 1;
  let   sortField       = 'date';
  let   sortDir         = 'desc';
  let   pendingDelete   = null;   // aula a excluir
  let   editingLesson   = null;   // aula de turma aberta no modal de registro
  let   makeupLesson    = null;   // falta justificada que a aula do modal vai repor

  /* ====== Refs ====== */
  const searchInput     = document.getElementById('attStudentSearch');
  const teacherFilter   = document.getElementById('attTeacherFilter');
  const classFilter     = document.getElementById('attClassFilter');
  const statusFilter    = document.getElementById('attStatusFilter');
  const tbody           = document.getElementById('attendanceTableBody');

  /* ====== Carregar todos os dados ====== */
  async function load() {
    [allAttendance, allStudents, allClasses, allTeachers, allProgCats, allProgConts, ctx] = await Promise.all([
      storage.getAttendance(),
      storage.getStudents(),
      storage.getClasses(),
      storage.getTeachers(),
      storage.getProgressCategories(),
      storage.getProgressContents(),
      storage.getContext(),
    ]);
  }

  /* ====== Init ====== */
  async function init() {
    await load();
    populateClassFilter();
    populateTeacherFilter();
    loadStats();
    render();
  }

  /* Começa no mês atual, o mesmo dos cards */
  const period = HT.periodo.create(document.getElementById('attPeriod'), {
    ...HT.periodo.monthRange(utils.getCurrentMonth()),
    onChange: () => { currentPage = 1; render(); },
  });

  function populateClassFilter() {
    if (!classFilter) return;
    classFilter.innerHTML = '<option value="">Todas as turmas</option>'
      + allClasses.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  }

  /* ====== Professor (só o admin) ======
     Vale o responsável no dia da aula, o mesmo que recebe o repasse */
  function teacherKey(r) {
    if (!r.teacherId) return 'none';
    return allTeachers.some(t => t.id === r.teacherId) ? r.teacherId : 'removed';
  }

  function populateTeacherFilter() {
    if (ctx.role !== 'admin') return;
    const option = (value, text) => `<option value="${value}">${utils.escapeHtml(text)}</option>`;
    teacherFilter.innerHTML = option('', 'Todos os professores')
      + allTeachers.map(t => option(t.id, t.name)).join('')
      + option('none', 'Sem professor')
      + (allAttendance.some(r => teacherKey(r) === 'removed') ? option('removed', 'Professores removidos') : '');
  }

  /* Registros do professor escolhido: base da tabela, dos cards e das reposições */
  function teacherAttendance() {
    const teacher = ctx.role === 'admin' ? teacherFilter.value : '';
    return teacher ? allAttendance.filter(r => teacherKey(r) === teacher) : allAttendance;
  }

  /* ====== Aulas ======
     O banco guarda um registro por aluno; a tela trabalha com aulas
     (utils.groupLessons): a turma inteira numa linha só. */
  const canEditLesson = l => l.records.every(canEdit);
  const findLesson    = key => utils.groupLessons(allAttendance).find(l => l.key === key) || null;
  const studentName   = r => findStudent(r.studentId)?.name || '—';
  const byName        = (a, b) => studentName(a).localeCompare(studentName(b));

  function lessonStatusBadge(lesson) {
    if (!lesson.classId) return utils.statusBadge(lesson.records[0].status);
    const total   = lesson.records.length;
    const present = lesson.records.filter(r => r.status === 'present').length;
    const type    = present === total ? 'present' : present ? 'justified' : 'absent';
    return `<span class="badge badge--${type}">${present} de ${total} presente${total !== 1 ? 's' : ''}</span>`;
  }

  function lessonStudents(lesson) {
    const mark = { absent: ' <span class="att-mark att-mark--absent">(falta)</span>',
                   justified: ' <span class="att-mark att-mark--justified">(falta justificada)</span>' };
    return [...lesson.records].sort(byName)
      .map(r => studentName(r) + (lesson.classId ? (mark[r.status] || '') : ''))
      .join(', ');
  }

  /* ====== Reposições ======
     Aula só com faltas justificadas não é paga ao professor: fica em aberto aqui
     até alguém registrar a reposição, que é uma aula nova ligada à falta. */
  const lessonTitle = l => l.classId ? (findClass(l.classId)?.name || 'Turma') : studentName(l.records[0]);

  function makeupNote(lesson, openKeys) {
    const original = allAttendance.find(r => r.id === lesson.records[0].makeupFor);
    const makeup   = allAttendance.find(r => lesson.records.some(x => x.id === r.makeupFor));
    const notes = [
      original && `Reposição de ${utils.formatDate(original.date)}`,
      makeup   && `Reposta em ${utils.formatDate(makeup.date)}`,
      openKeys.has(lesson.key) && 'Reposição em aberto',
    ].filter(Boolean);
    return notes.length ? `<div class="att-makeup-note">${notes.join(' · ')}</div>` : '';
  }

  /* Procura em todos os registros: a reposição pode ter sido dada por outro professor */
  function openMakeupLessons() {
    const keys = new Set(teacherAttendance().map(r => r.id));
    return utils.openMakeups(allAttendance).filter(l => keys.has(l.key));
  }

  function renderMakeups() {
    const open    = openMakeupLessons().sort((a, b) => a.date.localeCompare(b.date));
    const section = document.getElementById('makeupsSection');
    section.classList.toggle('d-none', !open.length);
    utils.setTextContent('makeupsCount', open.length);
    const list = document.getElementById('makeupsList');
    list.innerHTML = open.map(l => `
      <div class="makeup-row">
        <div>
          <div class="makeup-row-title">${utils.escapeHtml(lessonTitle(l))}</div>
          <div class="text-small text-muted">${l.classId ? 'Turma' : 'Aula individual'} · falta justificada em ${utils.formatDate(l.date)}</div>
        </div>
        <button class="btn btn--ghost btn--sm" data-key="${l.key}">
          <i class="fa-solid fa-rotate-right"></i> Registrar reposição</button>
      </div>`).join('');
    list.querySelectorAll('button').forEach(btn =>
      btn.addEventListener('click', () => openMakeup(btn.dataset.key)));
  }

  /* ====== Stats ====== */
  function loadStats() {
    const month   = utils.getCurrentMonth();
    const records = teacherAttendance().filter(r => r.date.startsWith(month));
    const present = records.filter(r => r.status === 'present').length;
    const absent  = records.filter(r => r.status !== 'present').length;
    const rate    = records.length ? Math.round((present / records.length) * 100) : 0;

    utils.setTextContent('statMonthLessons', utils.groupLessons(records).length);
    utils.setTextContent('statMonthPresent', present);
    utils.setTextContent('statMonthAbsent',  absent);
    utils.setTextContent('statMonthRate',    `${rate}%`);
  }

  /* ====== Filtro e Ordenação ====== */
  function getFiltered() {
    const q      = (searchInput?.value || '').toLowerCase();
    const { from, to } = period.value;
    const cls    = classFilter?.value  || '';
    const status = statusFilter?.value || '';

    /* Busca e status: basta um aluno corresponder para a aula aparecer inteira */
    return utils.groupLessons(teacherAttendance()).filter(l => {
      if (from && l.date < from) return false;
      if (to   && l.date > to)   return false;
      if (cls  && l.classId !== cls) return false;
      return l.records.some(r =>
        (!status || r.status === status) &&
        (!q || (findStudent(r.studentId)?.name || '').toLowerCase().includes(q)));
    });
  }

  function getSorted(list) {
    return [...list].sort((a, b) => {
      let va, vb;
      if (sortField === 'date') {
        va = a.date; vb = b.date;
      } else if (sortField === 'student') {
        va = [...a.records].sort(byName).map(studentName).join();
        vb = [...b.records].sort(byName).map(studentName).join();
      } else if (sortField === 'status') {
        /* Proporção de presentes: aulas com mais faltas primeiro */
        const rate = l => l.records.filter(r => r.status === 'present').length / l.records.length;
        va = rate(a); vb = rate(b);
      } else {
        va = a[sortField] || ''; vb = b[sortField] || '';
      }
      const cmp = va < vb ? -1 : va > vb ? 1 : 0;
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }

  /* ====== Render tabela ====== */
  function render() {
    const filtered = getFiltered();
    const sorted   = getSorted(filtered);
    const total    = sorted.length;
    const pages    = Math.ceil(total / PAGE_SIZE) || 1;
    currentPage    = Math.min(currentPage, pages);

    const page = sorted.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
    const openKeys = new Set(utils.openMakeups(allAttendance).map(l => l.key));
    renderMakeups();

    // Contagem
    const countEl = document.getElementById('attCount');
    if (countEl) countEl.textContent = `${total} aula${total !== 1 ? 's' : ''}`;

    // Tabela
    if (tbody) {
      if (!page.length) {
        tbody.innerHTML = `<tr class="empty-row"><td colspan="6">
          <div class="empty-state"><i class="fa-regular fa-calendar-xmark empty-state-icon"></i>
          <p class="empty-state-title">Nenhum registro encontrado</p></div></td></tr>`;
      } else {
        tbody.innerHTML = page.map(l => {
          const r   = l.records[0];   // conteúdo e observações são iguais na aula toda
          const cls = l.classId ? findClass(l.classId) : null;
          return `
            <tr>
              <td>${utils.formatDate(l.date)}</td>
              <td class="att-students-cell">${lessonStudents(l)}</td>
              <td class="text-small text-muted">${l.classId ? (cls?.name || 'Turma') : 'Individual'}</td>
              <td>${lessonStatusBadge(l)}${makeupNote(l, openKeys)}</td>
              <td class="text-small text-muted">${r.lessonContent
                  ? `<span class="lesson-content-cell" title="${r.lessonContent.replace(/"/g,'&quot;')}">${r.lessonContent.length > 40 ? r.lessonContent.slice(0,40) + '…' : r.lessonContent}</span>`
                  : (r.notes || '—')}</td>
              <td>
                <div class="table-row-actions">${canEditLesson(l) ? `
                  <button class="action-btn action-btn--edit" data-key="${l.key}" title="Editar">
                    <i class="fa-solid fa-pen-to-square"></i>
                  </button>
                  <button class="action-btn action-btn--delete" data-key="${l.key}" title="Excluir">
                    <i class="fa-solid fa-trash"></i>
                  </button>` : `
                  <span class="text-small text-muted" title="Lançado por outra pessoa">—</span>`}
                </div>
              </td>
            </tr>`;
        }).join('');

        tbody.querySelectorAll('.action-btn--edit').forEach(btn =>
          btn.addEventListener('click', () => openEdit(btn.dataset.key)));
        tbody.querySelectorAll('.action-btn--delete').forEach(btn =>
          btn.addEventListener('click', () => confirmDelete(btn.dataset.key)));
      }
    }

    renderPagination(total, pages);
    updateSortIcons();
  }

  /* ====== Paginação ====== */
  function renderPagination(total, pages) {
    const info    = document.getElementById('attPaginationInfo');
    const pagesEl = document.getElementById('attPaginationPages');
    const prev    = document.getElementById('attPrevPage');
    const next    = document.getElementById('attNextPage');

    if (info)   info.textContent = total ? `${(currentPage-1)*PAGE_SIZE+1}–${Math.min(currentPage*PAGE_SIZE,total)} de ${total}` : '';
    if (prev)   prev.disabled = currentPage <= 1;
    if (next)   next.disabled = currentPage >= pages;

    if (pagesEl) {
      pagesEl.innerHTML = Array.from({ length: Math.min(pages, 7) }, (_, i) => {
        const p = i + 1;
        return `<button class="page-btn${p===currentPage?' page-btn--active':''}" data-page="${p}">${p}</button>`;
      }).join('');
      pagesEl.querySelectorAll('.page-btn').forEach(btn =>
        btn.addEventListener('click', () => { currentPage = +btn.dataset.page; render(); }));
    }
  }

  document.getElementById('attPrevPage')?.addEventListener('click', () => { currentPage--; render(); });
  document.getElementById('attNextPage')?.addEventListener('click', () => { currentPage++; render(); });

  /* ====== Ordenação ====== */
  function updateSortIcons() {
    document.querySelectorAll('#attendanceTable .sortable').forEach(th => {
      const icon = th.querySelector('.sort-icon');
      if (!icon) return;
      const field = th.dataset.sort;
      icon.className = 'fa-solid sort-icon ' +
        (field !== sortField ? 'fa-sort' : sortDir === 'asc' ? 'fa-sort-up sort-icon--asc' : 'fa-sort-down sort-icon--desc');
    });
  }

  document.querySelectorAll('#attendanceTable .sortable').forEach(th => {
    th.addEventListener('click', () => {
      const f = th.dataset.sort;
      if (sortField === f) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
      else { sortField = f; sortDir = 'asc'; }
      currentPage = 1;
      render();
    });
  });

  /* ====== Filtros ====== */
  searchInput?.addEventListener('input',  utils.debounce(() => { currentPage=1; render(); }, 300));
  teacherFilter?.addEventListener('change', () => { currentPage=1; loadStats(); render(); });
  classFilter?.addEventListener('change', () => { currentPage=1; render(); });
  statusFilter?.addEventListener('change',() => { currentPage=1; render(); });

  /* ====== Curriculum picker (modal de aula) — guias por categoria ====== */
  function buildCurriculumPicker() {
    const picker = document.getElementById('attCurriculumPicker');
    if (!picker) return;

    if (!allProgCats.length || !allProgConts.length) {
      picker.innerHTML = `<div class="att-curriculum-empty">Nenhum conteúdo cadastrado no currículo. Configure em <a href="../progresso/" style="color:var(--color-primary)">Progresso → Currículo</a>.</div>`;
      return;
    }

    /* Filtra só categorias que têm conteúdo */
    const activeCats = allProgCats.filter(cat =>
      allProgConts.some(c => c.categoryId === cat.id)
    );

    if (!activeCats.length) {
      picker.innerHTML = `<div class="att-curriculum-empty">Nenhum conteúdo no currículo.</div>`;
      return;
    }

    /* Guias */
    const tabsHtml = activeCats.map((cat, i) => {
      /* Extrai só o código do nível, ex: "A1 — Beginner" → "A1" */
      const label = cat.name.split('—')[0].trim() || cat.name;
      return `<button type="button" class="att-curr-tab${i === 0 ? ' att-curr-tab--active' : ''}"
                data-cat-idx="${i}">${label}</button>`;
    }).join('');

    /* Painéis (todos ficam no DOM — checkboxes são encontrados mesmo nos ocultos) */
    const panelsHtml = activeCats.map((cat, i) => {
      const items = allProgConts.filter(c => c.categoryId === cat.id);
      const itemsHtml = items.map(item => `
        <div class="att-curriculum-item">
          <input type="checkbox" id="pc_${item.id}" value="${item.id}" />
          <label for="pc_${item.id}">${item.title}</label>
        </div>`).join('');
      return `<div class="att-curr-panel${i === 0 ? ' att-curr-panel--active' : ''}"
                   data-cat-idx="${i}">${itemsHtml}</div>`;
    }).join('');

    picker.innerHTML = `
      <div class="att-curr-tabs">${tabsHtml}</div>
      <div class="att-curr-panels">${panelsHtml}</div>`;

    /* Troca de guia */
    picker.querySelectorAll('.att-curr-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = btn.dataset.catIdx;
        picker.querySelectorAll('.att-curr-tab').forEach(b =>
          b.classList.toggle('att-curr-tab--active', b.dataset.catIdx === idx));
        picker.querySelectorAll('.att-curr-panel').forEach(p =>
          p.classList.toggle('att-curr-panel--active', p.dataset.catIdx === idx));
      });
    });
  }

  function getCheckedContentIds() {
    /* Busca em todos os painéis, incluindo os ocultos */
    return Array.from(document.querySelectorAll('#attCurriculumPicker input[type="checkbox"]:checked'))
      .map(cb => cb.value);
  }

  /* ====== Modal Registrar Aula ====== */
  function openAttModal() {
    const form = document.getElementById('attForm');
    if (!form) return;
    form.reset();
    editingLesson = null;
    makeupLesson  = null;
    document.getElementById('attClassSelect').disabled = false;
    document.getElementById('attCurriculumGroup').hidden = false;
    document.getElementById('attDateError').textContent = '';
    document.getElementById('attId').value = '';
    document.getElementById('attModalTitle').textContent = 'Registrar Aula';
    document.getElementById('attDate').value = utils.getCurrentDate();
    const lc = document.getElementById('attLessonContent');
    if (lc) lc.value = '';

    // Popular select de turmas
    const attClassSelect = document.getElementById('attClassSelect');
    if (attClassSelect) {
      attClassSelect.innerHTML = '<option value="">Todos / Individual</option>'
        + allClasses.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
    }

    buildCurriculumPicker();
    buildStudentList(null);
    modals.open('attModalOverlay');
  }

  /* ====== Modal Editar Aula de Turma (mesmo formulário do registro) ====== */
  function openEditLesson(lesson) {
    openAttModal();
    editingLesson = lesson;
    document.getElementById('attModalTitle').textContent  = 'Editar Aula da Turma';
    document.getElementById('attDate').value              = lesson.date;
    document.getElementById('attLessonContent').value     = lesson.records[0].lessonContent;
    document.getElementById('attGeneralNotes').value      = lesson.records[0].notes;
    const classSelect = document.getElementById('attClassSelect');
    classSelect.value    = lesson.classId;
    classSelect.disabled = true;
    /* O progresso do currículo só é lançado no registro da aula */
    document.getElementById('attCurriculumGroup').hidden = true;
    fillLessonStudents(lesson, r => r.status);
  }

  /* Lista fixa com os alunos de uma aula já registrada */
  function fillLessonStudents(lesson, statusOf) {
    const container = document.getElementById('attStudentsList');
    container.classList.remove('att-students-selector--individual');
    container.innerHTML = '';
    [...lesson.records].sort(byName).forEach(r => {
      const row = makeStudentRow(findStudent(r.studentId) || { id: r.studentId, name: '—' });
      row.querySelector(`.att-status-btn[data-status="${statusOf(r)}"]`)?.click();
      container.appendChild(row);
    });
  }

  /* ====== Modal Registrar Reposição: mesmos alunos (e turma) da falta justificada ====== */
  function openMakeup(key) {
    const lesson = findLesson(key);
    if (!lesson) return;
    openAttModal();
    makeupLesson = lesson;
    document.getElementById('attModalTitle').textContent =
      `Reposição da aula de ${utils.formatDate(lesson.date)}`;
    const classSelect = document.getElementById('attClassSelect');
    classSelect.value    = lesson.classId || '';
    classSelect.disabled = true;
    fillLessonStudents(lesson, () => 'present');
  }

  function openEdit(key) {
    const lesson = findLesson(key);
    if (!lesson) return;
    if (lesson.classId) openEditLesson(lesson);
    else openEditRecord(lesson.records[0].id);
  }

  /* Alunos adicionados um a um, mas todos da mesma turma: é aula da turma */
  function sharedClassId(studentIds) {
    if (studentIds.length < 2) return null;
    const cls = allClasses.find(c => (ctx.role === 'admin' || c.teacherId === ctx.uid) && studentIds.every(id => (c.studentIds || []).includes(id)));
    return cls?.id || null;
  }

  document.getElementById('addAttendanceBtn')?.addEventListener('click', openAttModal);
  document.getElementById('attModalCancel')?.addEventListener('click', () => modals.close('attModalOverlay'));

  /* ---------- Selecionar turma no modal ---------- */
  document.getElementById('attClassSelect')?.addEventListener('change', (e) => {
    buildStudentList(e.target.value || null);
  });

  /* ---- Cria um elemento .att-student-row com handlers de status ---- */
  function makeStudentRow(s, { removable = false } = {}) {
    const row = document.createElement('div');
    row.className = 'att-student-row';
    row.dataset.studentId = s.id;

    const levelShort = utils.formatLevelShort(s.level || '');
    row.innerHTML = `
      <div class="att-student-name-wrap">
        <span class="att-student-name">${s.name}</span>
        ${levelShort ? `<span class="level-badge">${levelShort}</span>` : ''}
      </div>
      <div class="att-status-toggle">
        <button type="button" class="att-status-btn att-status-btn--present is-active" data-status="present">
          <i class="fa-solid fa-circle-check"></i> Presente
        </button>
        <button type="button" class="att-status-btn att-status-btn--absent" data-status="absent">
          <i class="fa-solid fa-circle-xmark"></i> Falta
        </button>
        <button type="button" class="att-status-btn att-status-btn--justified" data-status="justified">
          <i class="fa-solid fa-circle-exclamation"></i> Justif.
        </button>
      </div>
      <input type="hidden" name="att_${s.id}" value="present" />
      ${removable ? `<button type="button" class="att-remove-student" title="Remover"><i class="fa-solid fa-xmark"></i></button>` : ''}`;

    const input = row.querySelector('input[type=hidden]');
    const btns  = row.querySelectorAll('.att-status-btn');
    btns.forEach(btn => btn.addEventListener('click', () => {
      btns.forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      input.value = btn.dataset.status;
    }));

    if (removable) {
      row.querySelector('.att-remove-student').addEventListener('click', () => {
        row.remove();
        _syncIndividualEmpty();
        _refreshIndividualSearch();  // recoloca o aluno na lista do combobox
      });
    }

    return row;
  }

  /* ---- Mostra/esconde o estado vazio no modo individual ---- */
  function _syncIndividualEmpty() {
    const sel   = document.getElementById('attSelectedStudents');
    if (!sel) return;
    const hasRows = sel.querySelector('.att-student-row');
    const emptyEl = sel.querySelector('.att-individual-empty');
    if (!hasRows && !emptyEl) {
      sel.insertAdjacentHTML('beforeend', `
        <div class="att-individual-empty">
          <i class="fa-solid fa-user-plus"></i>
          <span>Busque e adicione os alunos desta aula acima</span>
        </div>`);
    } else if (hasRows && emptyEl) {
      emptyEl.remove();
    }
  }

  /* Guardamos a função de re-render do combobox para sincronizar ao remover alunos */
  let _individualRefresh = null;

  /* ---- Re-renderiza a lista do combobox (exclui já adicionados) ---- */
  function _refreshIndividualSearch() {
    if (_individualRefresh) _individualRefresh();
  }

  /* ---- Campo único: busca por digitação + lista completa no mesmo input ---- */
  function _setupIndividualSearch() {
    const inp      = document.getElementById('attStudentSearchInput');
    const dropdown = document.getElementById('attStudentDropdown');
    const toggle   = document.getElementById('attComboToggle');
    const combo    = document.getElementById('attStudentCombo');
    const sel      = document.getElementById('attSelectedStudents');
    if (!inp || !dropdown || !sel) return;

    const getAddedIds = () =>
      new Set([...sel.querySelectorAll('.att-student-row')].map(r => r.dataset.studentId));

    /* Monta as opções a partir da query atual (vazia = lista completa) */
    function renderList() {
      const q       = inp.value.trim().toLowerCase();
      const added   = getAddedIds();
      const matches = allStudents
        .filter(s => (s.status || 'active') === 'active'
          && !added.has(s.id) && (!q || s.name.toLowerCase().includes(q)))
        .sort((a, b) => a.name.localeCompare(b.name));

      if (!matches.length) {
        dropdown.innerHTML = `<div class="att-dropdown-empty">${
          q ? 'Nenhum aluno encontrado' : 'Todos os alunos já foram adicionados'
        }</div>`;
        return;
      }

      // Ao buscar, limita a 8 sugestões; sem busca, mostra a lista inteira (rolável)
      const list = q ? matches.slice(0, 8) : matches;
      dropdown.innerHTML = list.map(s => {
        const lvl = utils.formatLevelShort(s.level || '');
        return `<div class="att-dropdown-item" data-id="${s.id}" role="option">
          <span class="att-dropdown-name">${s.name}</span>
          ${lvl ? `<span class="level-badge">${lvl}</span>` : ''}
        </div>`;
      }).join('');
    }
    _individualRefresh = () => { if (!dropdown.hidden) renderList(); };

    function open()  {
      renderList();
      dropdown.hidden = false;
      combo?.classList.add('is-open');
      inp.setAttribute('aria-expanded', 'true');
    }
    function close() {
      dropdown.hidden = true;
      combo?.classList.remove('is-open');
      inp.setAttribute('aria-expanded', 'false');
    }

    inp.addEventListener('input', utils.debounce(open, 150));
    inp.addEventListener('focus', open);
    inp.addEventListener('blur', () => setTimeout(close, 150));

    /* Botão caret: alterna a lista completa */
    toggle?.addEventListener('mousedown', (e) => {
      e.preventDefault();
      if (dropdown.hidden) { inp.focus(); open(); }
      else { close(); }
    });

    /* Seleção de um aluno (delegação) */
    dropdown.addEventListener('mousedown', (e) => {
      const item = e.target.closest('.att-dropdown-item');
      if (!item) return;
      e.preventDefault(); // evita blur antes do clique
      const s = findStudent(item.dataset.id);
      if (!s) return;
      const emptyEl = sel.querySelector('.att-individual-empty');
      if (emptyEl) emptyEl.remove();
      sel.appendChild(makeStudentRow(s, { removable: true }));
      inp.value = '';
      renderList();   // mantém a lista aberta com os restantes
      inp.focus();
    });
  }

  /* ---- buildStudentList: ponto de entrada ---- */
  function buildStudentList(classId) {
    const container = document.getElementById('attStudentsList');
    if (!container) return;

    /* ---- MODO TURMA: carrega todos os alunos da turma pré-selecionados ---- */
    if (classId) {
      container.classList.remove('att-students-selector--individual');

      const students = (findClass(classId)?.studentIds || [])
        .map(id => findStudent(id)).filter(Boolean)
        .filter(s => (s.status || 'active') === 'active');

      if (!students.length) {
        container.innerHTML = `<div class="empty-state empty-state--sm">
          <i class="fa-solid fa-users"></i><p>Nenhum aluno nesta turma</p></div>`;
        return;
      }

      container.innerHTML = '';
      students.forEach(s => container.appendChild(makeStudentRow(s)));
      return;
    }

    /* ---- MODO INDIVIDUAL: campo único (busca + lista) ---- */
    container.classList.add('att-students-selector--individual');
    container.innerHTML = `
      <div class="att-student-search-wrap">
        <span class="att-search-option-label"><i class="fa-solid fa-user-plus"></i> Adicionar alunos</span>
        <div class="att-combobox" id="attStudentCombo">
          <i class="fa-solid fa-magnifying-glass att-combo-icon"></i>
          <input type="text" id="attStudentSearchInput" class="form-input att-combo-input"
                 placeholder="Buscar ou escolher da lista..." autocomplete="off"
                 role="combobox" aria-expanded="false" aria-controls="attStudentDropdown" />
          <button type="button" id="attComboToggle" class="att-combo-toggle" tabindex="-1" aria-label="Mostrar lista de alunos">
            <i class="fa-solid fa-chevron-down"></i>
          </button>
          <div class="att-student-dropdown" id="attStudentDropdown" role="listbox" hidden></div>
        </div>
      </div>
      <div id="attSelectedStudents">
        <div class="att-individual-empty">
          <i class="fa-solid fa-user-plus"></i>
          <span>Adicione os alunos desta aula acima</span>
        </div>
      </div>`;

    _setupIndividualSearch();
  }

  /* Quick actions */
  document.getElementById('markAllPresent')?.addEventListener('click', () => {
    document.querySelectorAll('.att-student-row').forEach(row => {
      row.querySelectorAll('.att-status-btn').forEach(b => b.classList.remove('is-active'));
      row.querySelector('.att-status-btn--present')?.classList.add('is-active');
      const inp = row.querySelector('input[type=hidden]');
      if (inp) inp.value = 'present';
    });
  });

  document.getElementById('markAllAbsent')?.addEventListener('click', () => {
    document.querySelectorAll('.att-student-row').forEach(row => {
      row.querySelectorAll('.att-status-btn').forEach(b => b.classList.remove('is-active'));
      row.querySelector('.att-status-btn--absent')?.classList.add('is-active');
      const inp = row.querySelector('input[type=hidden]');
      if (inp) inp.value = 'absent';
    });
  });

  /* ---------- Salvar frequência ---------- */
  document.getElementById('attForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const dateVal       = document.getElementById('attDate').value;
    let   classId       = document.getElementById('attClassSelect')?.value || null;
    const notes         = document.getElementById('attGeneralNotes')?.value || '';
    const lessonContent = document.getElementById('attLessonContent')?.value.trim() || '';
    const contentIds    = getCheckedContentIds();

    if (!dateVal) {
      document.getElementById('attDateError').textContent = 'Informe a data.';
      return;
    }
    if (makeupLesson && dateVal < makeupLesson.date) {
      document.getElementById('attDateError').textContent = 'A reposição não pode ser antes da falta.';
      return;
    }

    const rows = document.querySelectorAll('#attStudentsList .att-student-row');
    if (!rows.length) {
      utils.showToast('Adicione ao menos um aluno antes de salvar.', 'error');
      return;
    }

    const saveBtn = document.getElementById('saveAttBtn');
    if (saveBtn) saveBtn.classList.add('is-loading');

    try {
      /* Salvar registros de frequência */
      const attRows = Array.from(rows).map(row => ({
        studentId: row.dataset.studentId,
        status:    row.querySelector('input[type=hidden]')?.value || 'present',
      }));

      if (editingLesson) {
        classId = editingLesson.classId;
        await Promise.all(editingLesson.records.map(r => storage.saveAttendance({
          id: r.id, studentId: r.studentId, classId, date: dateVal, notes, lessonContent,
          status: attRows.find(a => a.studentId === r.studentId)?.status || r.status,
        })));
      } else if (makeupLesson) {
        classId = makeupLesson.classId;
        await Promise.all(makeupLesson.records.map(r => storage.saveAttendance({
          studentId: r.studentId, classId, date: dateVal, notes, lessonContent, makeupFor: r.id,
          status: attRows.find(a => a.studentId === r.studentId)?.status || 'present',
        })));
      } else {
        classId = classId || sharedClassId(attRows.map(r => r.studentId));
        await Promise.all(attRows.map(({ studentId, status }) =>
          storage.saveAttendance({ studentId, classId, date: dateVal, status, notes, lessonContent })
        ));
      }

      /* Registrar progresso nos conteúdos selecionados (apenas presentes/justificados) */
      if (!editingLesson && contentIds.length) {
        const eligible = attRows.filter(r => r.status === 'present' || r.status === 'justified');
        const progressRecords = [];
        eligible.forEach(({ studentId }) => {
          contentIds.forEach(contentId => {
            progressRecords.push({ studentId, contentId, status: 'realizado', date: dateVal, notes: '' });
          });
        });
        if (progressRecords.length) {
          await storage.bulkSaveStudentProgress(progressRecords);
        }
      }

      modals.close('attModalOverlay');
      utils.showToast(editingLesson ? 'Frequência atualizada!' : makeupLesson ? 'Reposição registrada!' : 'Frequência registrada!', 'success');
      allAttendance = await storage.getAttendance();
      loadStats();
      render();
    } catch (err) {
      utils.showToast('Erro ao registrar frequência.', 'error');
      console.error(err);
    } finally {
      if (saveBtn) saveBtn.classList.remove('is-loading');
    }
  });

  /* ====== Modal Editar Registro Individual ====== */
  function openEditRecord(id) {
    const record = allAttendance.find(r => r.id === id);
    if (!record) return;

    // Popular select de alunos
    const sel = document.getElementById('attEditStudentSelect');
    if (sel) {
      sel.innerHTML = '<option value="">Selecione o aluno</option>'
        + allStudents
            .filter(s => (s.status || 'active') === 'active' || s.id === record.studentId)
            .map(s =>
              `<option value="${s.id}"${s.id === record.studentId ? ' selected' : ''}>${s.name}</option>`
            ).join('');
      /* A reposição e a falta são do mesmo aluno: com essa ligação, o aluno não muda */
      sel.disabled = !!record.makeupFor || allAttendance.some(r => r.makeupFor === record.id);
    }
    const errEl = document.getElementById('attEditStudentError');
    if (errEl) errEl.textContent = '';

    document.getElementById('attEditId').value            = id;
    document.getElementById('attEditDate').value          = record.date;
    document.getElementById('attEditLessonContent').value = record.lessonContent || '';
    document.getElementById('attEditNotes').value         = record.notes || '';

    const radio = document.querySelector(`#attEditForm input[name="status"][value="${record.status}"]`);
    if (radio) radio.checked = true;

    modals.open('attEditOverlay');
  }

  document.getElementById('attEditCancel')?.addEventListener('click', () => modals.close('attEditOverlay'));

  document.getElementById('attEditForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id            = document.getElementById('attEditId').value;
    const studentId     = document.getElementById('attEditStudentSelect')?.value;
    const date          = document.getElementById('attEditDate').value;
    const status        = document.querySelector('#attEditForm input[name="status"]:checked')?.value;
    const lessonContent = document.getElementById('attEditLessonContent')?.value.trim() || '';
    const notes         = document.getElementById('attEditNotes').value;

    const errEl = document.getElementById('attEditStudentError');
    if (!studentId) {
      if (errEl) errEl.textContent = 'Selecione o aluno.';
      return;
    }
    if (errEl) errEl.textContent = '';
    if (!status) return;

    try {
      await storage.saveAttendance({ id, studentId, classId: allAttendance.find(r => r.id === id)?.classId, date, status, lessonContent, notes });
      modals.close('attEditOverlay');
      utils.showToast('Frequência atualizada!', 'success');
      allAttendance = await storage.getAttendance();
      loadStats();
      render();
    } catch (err) {
      utils.showToast('Erro ao atualizar registro.', 'error');
      console.error(err);
    }
  });

  /* ====== Confirmar Exclusão ====== */
  function confirmDelete(key) {
    pendingDelete = findLesson(key);
    if (!pendingDelete) return;
    const n = pendingDelete.records.length;
    utils.setTextContent('deleteConfirmDesc', pendingDelete.classId
      ? `Excluir a aula da turma ${findClass(pendingDelete.classId)?.name || ''} de ${utils.formatDate(pendingDelete.date)}? A frequência ${n > 1 ? `dos ${n} alunos` : 'do aluno'} será apagada.`
      : 'Tem certeza que deseja excluir este registro?');
    modals.open('deleteConfirmOverlay');
  }

  document.getElementById('deleteConfirm')?.addEventListener('click', async () => {
    if (!pendingDelete) return;
    try {
      await storage.deleteAttendance(pendingDelete.records.map(r => r.id));
      modals.close('deleteConfirmOverlay');
      utils.showToast(pendingDelete.classId ? 'Aula excluída.' : 'Registro excluído.', 'warning');
      pendingDelete = null;
      allAttendance = await storage.getAttendance();
      loadStats();
      render();
    } catch (err) {
      utils.showToast('Erro ao excluir registro.', 'error');
      console.error(err);
    }
  });

  document.getElementById('deleteCancel')?.addEventListener('click', () => {
    modals.close('deleteConfirmOverlay');
    pendingDelete = null;
  });

  /* ====== Exportar CSV ====== */
  document.getElementById('exportAttBtn')?.addEventListener('click', () => {
    const filtered = getSorted(getFiltered());
    if (!filtered.length) {
      utils.showToast('Nenhum registro para exportar.', 'warning');
      return;
    }

    const header = ['Data', 'Aluno(s)', 'Turma', 'Status', 'Conteúdo Ministrado', 'Observações'];
    const statusLabel = { present: 'Presente', absent: 'Falta', justified: 'Justificada' };

    const rows = filtered.map(l => {
      const r       = l.records[0];
      const label   = x => statusLabel[x.status] || x.status;
      const present = l.records.filter(x => x.status === 'present').length;
      return [
        utils.formatDate(l.date),
        [...l.records].sort(byName).map(x => studentName(x) + (l.classId ? ` (${label(x)})` : '')).join('; '),
        l.classId ? (findClass(l.classId)?.name || 'Turma') : 'Individual',
        l.classId ? `${present} de ${l.records.length} presentes` : label(r),
        r.lessonContent || '',
        r.notes || '',
      ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');
    });

    const csv     = [header.join(','), ...rows].join('\n');
    const blob    = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url     = URL.createObjectURL(blob);
    const a       = document.createElement('a');
    const month   = utils.getCurrentMonth();
    a.href        = url;
    a.download    = `frequencia_${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    utils.showToast('Exportação concluída!', 'success');
  });

  /* ====== Init ====== */
  await init();
});
