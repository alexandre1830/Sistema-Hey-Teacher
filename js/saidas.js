/* ==========================================================================
   SAIDAS.JS — Seção "Saídas" de Finanças: repasse dos professores
   O cálculo fica em repasses.js; aqui só a tela e o registro dos pagamentos.
   ========================================================================== */

window.HT = window.HT || {};

HT.saidas = (() => {

  const { utils, storage, modals, payouts } = HT;
  const money = utils.formatCurrency;

  let data  = null;                          // dados do cálculo (null enquanto carrega)
  let month = utils.getCurrentMonth();
  let confirmDelete = () => {};              // vem de financas.js (mesma janela de confirmação)

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const lessonsText = n => plural(n, 'aula', 'aulas');

  /* ====== Carregar ====== */
  async function init(students, confirmFn) {
    confirmDelete = confirmFn;
    try {
      const [teachers, classes, attendance, rates, paid] = await Promise.all([
        storage.getTeachers(),
        storage.getClasses(),
        storage.getAttendance(),
        storage.getTeacherRates(),
        storage.getTeacherPayouts(),
      ]);
      data = { teachers, students, classes, attendance, rates, payouts: paid };
      render(month);
    } catch (err) {
      console.error(err);
      document.getElementById('payoutCardsGrid').innerHTML = `
        <div class="empty-state">
          <i class="fa-solid fa-triangle-exclamation empty-state-icon"></i>
          <p class="empty-state-title">Não foi possível carregar os repasses</p>
          <p class="empty-state-desc">Recarregue a página para tentar de novo.</p>
        </div>`;
    }
  }

  /* ====== Resumo e cards ====== */
  function render(newMonth) {
    month = newMonth;
    if (!data) return;

    const list = payouts.monthSummary(month, data);
    const sum  = fn => list.reduce((total, t) => total + fn(t), 0);

    utils.setTextContent('outProjected',     money(sum(t => t.projected)));
    utils.setTextContent('outProjectedNote', lessonsText(sum(t => t.done.count + t.upcoming.count)) + ' no mês');
    utils.setTextContent('outDone',          money(sum(t => t.done.value)));
    utils.setTextContent('outDoneNote',      lessonsText(sum(t => t.done.count)));
    utils.setTextContent('outPaid',          money(sum(t => t.paid)));
    utils.setTextContent('outPaidNote',      plural(sum(t => t.payments.length), 'pagamento', 'pagamentos'));
    utils.setTextContent('outDue',           money(sum(t => t.due)));

    const [y, m] = month.split('-').map(Number);
    utils.setTextContent('payoutPeriod', `01/${String(m).padStart(2, '0')} a ${utils.formatDate(utils.toLocalDate(new Date(y, m, 0)))}`);

    const grid = document.getElementById('payoutCardsGrid');
    grid.innerHTML = list.length ? list.map(card).join('') : `
      <div class="empty-state">
        <i class="fa-solid fa-chalkboard-user empty-state-icon"></i>
        <p class="empty-state-title">Nenhum professor cadastrado</p>
        <p class="empty-state-desc">Convide um professor, defina o valor por aula e coloque-o como responsável pelas turmas e alunos.</p>
        <a class="btn btn--primary" href="../professores/"><i class="fa-solid fa-chalkboard-user"></i> Ir para Professores</a>
      </div>`;

    grid.querySelectorAll('[data-pay]').forEach(btn =>
      btn.addEventListener('click', () => openForm({ teacherId: btn.dataset.pay })));
    grid.querySelectorAll('[data-lessons]').forEach(btn =>
      btn.addEventListener('click', () => openLessons(list.find(t => t.id === btn.dataset.teacher), btn.dataset.lessons)));
    /* O card inteiro abre as aulas do mês; os botões e links dentro dele mantêm a própria ação */
    grid.querySelectorAll('[data-card]').forEach(el =>
      el.addEventListener('click', e => {
        if (!e.target.closest('a, button')) openLessons(list.find(t => t.id === el.dataset.card), 'all');
      }));
    grid.querySelectorAll('[data-edit]').forEach(btn =>
      btn.addEventListener('click', () => openForm({ id: btn.dataset.edit })));
    grid.querySelectorAll('[data-delete]').forEach(btn =>
      btn.addEventListener('click', () => askDelete(btn.dataset.delete)));
  }

  function badge(t) {
    const now = utils.getCurrentMonth();
    const b   = (type, text) => `<span class="badge badge--${type}">${text}</span>`;
    if (t.rate === null && t.done.count + t.upcoming.count) return b('overdue', 'Sem valor');
    if (!t.projected && !t.paid)      return b('inactive', 'Sem aulas');
    if (t.paid >= t.projected - .005) return b('paid', 'Pago');
    if (t.paid)                       return b('pending', 'Pago em parte');
    if (month > now)                  return b('inactive', 'Previsto');
    return month < now ? b('pending', 'A pagar') : b('pending', 'Em aberto');
  }

  function card(t) {
    const line = (label, value, note = '', cls = '') => `
      <div class="payout-line ${cls}">
        <span>${label}${note ? ` <small>${note}</small>` : ''}</span>
        <strong>${value}</strong>
      </div>`;

    /* Linha de aulas: clicável quando há o que detalhar */
    const lessonsLine = (label, kind) => {
      const { count, value } = t[kind];
      if (!count) return line(label, money(value), lessonsText(count));
      return `
        <button type="button" class="payout-line payout-line--link" data-lessons="${kind}" data-teacher="${t.id}" aria-haspopup="dialog">
          <span>${label} <small>${lessonsText(count)} <i class="fa-solid fa-chevron-right" aria-hidden="true"></i></small></span>
          <strong>${money(value)}</strong>
        </button>`;
    };

    const payments = t.payments.map(p => `
      <div class="payment-record">
        <span class="payment-record-ref">Pago em ${utils.formatDate(p.paidDate)}</span>
        <span class="payment-record-amount">${money(p.amount)}</span>
        <div class="payment-record-actions">
          <button class="action-btn action-btn--edit" data-edit="${p.id}" title="Editar">
            <i class="fa-solid fa-pen-to-square"></i></button>
          <button class="action-btn action-btn--delete" data-delete="${p.id}" title="Excluir">
            <i class="fa-solid fa-trash"></i></button>
        </div>
      </div>`).join('');

    const rate = t.rate === null
      ? (t.removed ? 'Sem valor por aula' : '<a href="../professores/">Definir valor por aula</a>')
      : `${money(t.rate)} por aula`;

    const hasLessons = t.done.count + t.upcoming.count > 0;
    const name       = utils.escapeHtml(t.name);

    return `
      <div class="payment-card payout-card${hasLessons ? ' payout-card--link' : ''}"${hasLessons ? ` data-card="${t.id}"` : ''}>
        <div class="payment-card-header">
          <div class="payment-card-avatar">${utils.escapeHtml(utils.getInitials(t.name))}</div>
          <div class="payout-card-info">
            <div class="payment-card-name">${hasLessons
              ? `<button type="button" class="payout-card-open" data-lessons="all" data-teacher="${t.id}" aria-haspopup="dialog" title="Ver as aulas do mês">${name}</button>`
              : name}</div>
            <div class="payment-card-fee">${rate}${t.removed ? ' · acesso removido' : ''}</div>
          </div>
          ${badge(t)}
        </div>
        <div class="payment-card-body">
          ${lessonsLine('Aulas dadas', 'done')}
          ${month >= utils.getCurrentMonth() ? lessonsLine('Agendadas até o fim do mês', 'upcoming') : ''}
          ${line('Total projetado', money(t.projected), '', 'payout-line--total')}
          ${t.makeups ? `<a class="payout-makeups" href="../frequencia/"><i class="fa-solid fa-rotate-right"></i> ${plural(t.makeups, 'reposição em aberto', 'reposições em aberto')}</a>` : ''}
          ${payments}
          ${t.paid && t.due ? line('Falta pagar', money(t.due)) : ''}
        </div>
        <button class="payment-card-add" data-pay="${t.id}">
          <i class="fa-solid fa-plus"></i> Registrar repasse
        </button>
      </div>`;
  }

  /* ====== Detalhamento das aulas ====== */
  const el = id => document.getElementById(id);

  function endTime(time, duration) {
    const [h, m] = time.split(':').map(Number);
    const end    = h * 60 + m + Number(duration);
    return `${String(Math.floor(end / 60) % 24).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
  }

  /* Agendada: horário. Dada: quem participou (o horário não fica no registro) */
  function lessonNote(l) {
    const type = l.classId ? 'Turma' : 'Individual';
    if (l.time) return `${type} · ${l.time} às ${endTime(l.time, l.duration)}`;
    const present = l.records.filter(r => r.status === 'present').length;
    const status  = l.classId ? `${present} de ${plural(l.records.length, 'presente', 'presentes')}`
      : present ? 'Presente' : 'Falta sem aviso';
    return `${type} · ${status}${l.records[0].makeupFor ? ' · Reposição' : ''}`;
  }

  function lessonName(l) {
    return l.classId
      ? data.classes.find(c => c.id === l.classId)?.name    || 'Turma excluída'
      : data.students.find(s => s.id === l.studentId)?.name || 'Aluno removido';
  }

  /* Quantas aulas de cada aluno ou turma, de quem tem mais para quem tem menos */
  function lessonsSummary(lessons) {
    const groups = new Map();
    lessons.forEach(l => {
      const key = l.classId || l.studentId;
      const g   = groups.get(key) || { name: lessonName(l), count: 0 };
      g.count++;
      groups.set(key, g);
    });
    return [...groups.values()]
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'pt-BR'))
      .map(g => `<li><strong>${utils.escapeHtml(g.name)}</strong> ${lessonsText(g.count)}</li>`)
      .join('');
  }

  function lessonRow(l) {
    const weekday = new Date(`${l.date}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
    return `
      <li class="lesson-row">
        <span class="lesson-row-date"><strong>${l.date.slice(8)}/${l.date.slice(5, 7)}</strong><small>${weekday}</small></span>
        <span class="lesson-row-info"><strong>${utils.escapeHtml(lessonName(l))}</strong><small>${lessonNote(l)}</small></span>
        <span class="lesson-row-value">${money(l.value)}</span>
      </li>`;
  }

  const LESSON_TITLES = { done: 'Aulas dadas', upcoming: 'Aulas agendadas', all: 'Aulas do mês' };

  /* kind: 'done', 'upcoming' ou 'all' (as duas, separadas por título quando há dos dois tipos) */
  function openLessons(t, kind) {
    const groups  = (kind === 'all' ? ['done', 'upcoming'] : [kind]).filter(k => t[k].count);
    const lessons = groups.flatMap(k => t[k].lessons);
    const value   = groups.reduce((sum, k) => sum + t[k].value, 0);
    el('lessonsModalTitle').textContent    = LESSON_TITLES[kind];
    el('lessonsModalSubtitle').textContent = `${t.name} · ${utils.formatMonthYear(month)}`;
    el('lessonsSummary').innerHTML         = lessonsSummary(lessons);
    el('lessonsList').innerHTML            = groups.map(k =>
      (groups.length > 1 ? `<li class="lesson-group">${LESSON_TITLES[k]} <small>${lessonsText(t[k].count)}</small></li>` : '')
      + t[k].lessons.map(lessonRow).join('')).join('');
    el('lessonsModalCount').textContent    = lessonsText(lessons.length);
    el('lessonsModalTotal').textContent    = money(value);
    modals.open('lessonsModalOverlay');
    el('lessonsModalBody').scrollTop = 0;
  }

  /* ====== Registrar / editar repasse ====== */

  function openForm({ id = null, teacherId = '' } = {}) {
    if (!data) return;
    const p = id ? data.payouts.find(x => x.id === id) : null;
    el('payoutForm').reset();
    ['payoutTeacherError', 'payoutRefError', 'payoutAmountError'].forEach(e => { el(e).textContent = ''; });
    el('payoutId').value = p?.id || '';
    el('payoutModalTitle').textContent = p ? 'Editar Repasse' : 'Registrar Repasse';

    /* Professor removido só aparece nos meses em que tem aula ou pagamento */
    const options = payouts.monthSummary(p?.reference || month, data);
    el('payoutTeacher').innerHTML = '<option value="">Selecione o professor</option>'
      + options.map(t => `<option value="${t.id}">${utils.escapeHtml(t.name)}</option>`).join('');

    el('payoutTeacher').value   = p?.teacherId || teacherId;
    el('payoutReference').value = p?.reference || month;
    el('payoutDate').value      = p?.paidDate  || utils.getCurrentDate();
    el('payoutNotes').value     = p?.notes     || '';
    const method = document.querySelector(`#payoutForm input[value="${p?.method || 'pix'}"]`);
    if (method) method.checked = true;
    el('payoutHint').textContent = '';
    if (p) el('payoutAmount').value = p.amount;
    else   suggestAmount();
    modals.open('payoutModalOverlay');
  }

  /* Sugere o que falta pagar das aulas já dadas no mês escolhido */
  function suggestAmount() {
    if (el('payoutId').value) return;
    const ref = el('payoutReference').value;
    const t   = ref && payouts.monthSummary(ref, data).find(x => x.id === el('payoutTeacher').value);
    el('payoutAmount').value     = t?.due ? t.due.toFixed(2) : '';
    el('payoutHint').textContent = t
      ? `Aulas dadas em ${utils.formatMonthYear(ref)}: ${lessonsText(t.done.count)} (${money(t.done.value)}). Já pago: ${money(t.paid)}.`
      : '';
  }

  async function save(e) {
    e.preventDefault();
    const id        = el('payoutId').value;
    const teacherId = el('payoutTeacher').value;
    const reference = el('payoutReference').value;
    const amount    = Number(el('payoutAmount').value);
    el('payoutTeacherError').textContent = teacherId  ? '' : 'Selecione o professor.';
    el('payoutRefError').textContent     = reference  ? '' : 'Informe o mês.';
    el('payoutAmountError').textContent  = amount > 0 ? '' : 'Informe o valor.';
    if (!teacherId || !reference || !(amount > 0)) return;

    const btn = el('savePayoutBtn');
    btn.classList.add('is-loading');
    try {
      await storage.saveTeacherPayout({
        id: id || undefined, teacherId, reference, amount,
        teacherName: el('payoutTeacher').selectedOptions[0].textContent,
        paidDate: el('payoutDate').value || utils.getCurrentDate(),
        method:   document.querySelector('#payoutForm input[name="payoutMethod"]:checked')?.value,
        notes:    el('payoutNotes').value.trim(),
      });
      modals.close('payoutModalOverlay');
      utils.showToast(id ? 'Repasse atualizado!' : 'Repasse registrado!', 'success');
      data.payouts = await storage.getTeacherPayouts();
      render(month);
    } catch (err) {
      utils.showToast('Erro ao salvar o repasse. Tente novamente.', 'error');
      console.error(err);
    } finally {
      btn.classList.remove('is-loading');
    }
  }

  function askDelete(id) {
    const p = data.payouts.find(x => x.id === id);
    if (!p) return;
    confirmDelete(`Excluir o repasse de ${money(p.amount)} para ${p.teacherName}, pago em ${utils.formatDate(p.paidDate)}?`, async () => {
      await storage.deleteTeacherPayout(id);
      data.payouts = await storage.getTeacherPayouts();
      utils.showToast('Repasse excluído.', 'warning');
      render(month);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    el('addPayoutBtn').addEventListener('click', () => openForm());
    el('payoutModalCancel').addEventListener('click', () => modals.close('payoutModalOverlay'));
    el('payoutForm').addEventListener('submit', save);
    el('payoutTeacher').addEventListener('change', suggestAmount);
    el('payoutReference').addEventListener('change', suggestAmount);
  });

  return { init, render };
})();
