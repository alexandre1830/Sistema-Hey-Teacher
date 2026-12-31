/* ==========================================================================
   FINANCAS.JS — Gestão financeira (Supabase async)
   O professor abre a mesma página, mas só vê o próprio salário (salario.js)
   ========================================================================== */

document.addEventListener('DOMContentLoaded', async () => {

  const { utils, storage, modals, anexo } = HT;
  const paymentPdf = anexo.create('paymentPdf');
  const { lastDayOfMonth, dueDateFor } = utils;

  /* ====== Cache local ====== */
  let allStudents = [];
  let allPayments = [];

  /* ====== Helpers de busca no cache ====== */
  function findStudent(id) { return allStudents.find(s => s.id === id) || null; }

  /* ====== Estado ====== */
  let isTeacher       = false;
  let currentMonth    = utils.getCurrentMonth();
  let viewMode        = 'cards';   // 'cards' | 'table'
  const PAGE_SIZE     = 15;
  let  currentPage    = 1;
  let  sortField      = 'student';
  let  sortDir        = 'asc';
  let  pendingDelete   = null;     // função que exclui o item da janela de confirmação
  let  revenueChart    = null;     // barras por mês: receita (admin) ou salário (professor)
  let  chartYear       = new Date().getFullYear();
  let  statusChart     = null;

  /* ====== Refs ====== */
  const periodLabel = document.getElementById('currentPeriod');

  /* ====== Carregar todos os dados ====== */
  async function load() {
    [allStudents, allPayments] = await Promise.all([
      storage.getStudents(),
      storage.getPayments(),
    ]);
    await storage.fillMissingStartDates(allStudents, allPayments);
  }

  /* Entra nas contas: aluno existente e mês a partir do início dele */
  const counts = p => utils.countsInFinances(p, findStudent(p.studentId));

  /* ====== Mensalidades previstas ====== */
  /* Aluno deve mensalidade no mês: com valor e dentro do contrato
     (sem início de contrato, conta a partir do mês de cadastro).
     Com término, só deve o que vence até esse dia; inativo sem término não deve nada */
  function isBillable(s, month) {
    if (!(Number(s.monthlyFee) > 0)) return false;
    const start = (s.contractStart || (s.createdAt ? utils.toLocalDate(s.createdAt) : '')).slice(0, 7);
    if (start && month < start) return false;
    if (s.contractEnd) return dueDateFor(s, month) <= s.contractEnd;
    return (s.status || 'active') === 'active';
  }

  /* Cobrança em aberto que venceria depois do término do contrato: não é mais devida */
  function isAfterEnd(p) {
    const s = findStudent(p.studentId);
    return p.status !== 'paid' && !!s?.contractEnd && (p.dueDate || dueDateFor(s, p.reference)) > s.contractEnd;
  }

  /* Pago é sempre manual; o resto é pendente ou atrasado conforme o vencimento
     (sem vencimento, vale o último dia do mês de referência) */
  function effectiveStatus(p) {
    if (p.status === 'paid') return 'paid';
    const due = p.dueDate || `${p.reference}-${lastDayOfMonth(p.reference)}`;
    return utils.isOverdue(due, p.status) ? 'overdue' : 'pending';
  }

  /* Primeiro mês com algum pagamento lançado: antes dele o sistema não era usado
     para controlar pagamentos, então não há cobrança automática (sem lançamentos, o mês atual) */
  function trackingStartMonth() {
    return allPayments.reduce((min, p) => (p.reference < min ? p.reference : min), utils.getCurrentMonth());
  }

  /* Pagamentos do mês: registros salvos + mensalidades previstas ainda sem registro.
     Registro fora do contrato aparece na lista, mas não entra nas somas (counted) */
  function getMonthPayments(month) {
    const saved      = allPayments.filter(p => p.reference === month && findStudent(p.studentId));
    const withRecord = new Set(saved.map(p => p.studentId));
    const tracked    = month >= trackingStartMonth();
    const expected   = allStudents
      .filter(s => tracked && isBillable(s, month) && !withRecord.has(s.id))
      .map(s => ({
        id: null, virtual: true, studentId: s.id, reference: month,
        amount: Number(s.monthlyFee), dueDate: dueDateFor(s, month), status: 'pending',
        paidDate: null, method: null,
      }));
    return [...saved, ...expected].map(p => ({ ...p, status: effectiveStatus(p), counted: counts(p) && !isAfterEnd(p) }));
  }

  /* Faturamento projetado: mensalidades devidas no mês + o que já foi pago por quem
     não deve mais (ex.: pagou adiantado e saiu antes do vencimento) */
  function getProjectedRevenue(month) {
    const due     = allStudents.filter(s => isBillable(s, month));
    const dueIds  = new Set(due.map(s => s.id));
    const extra   = allPayments.filter(p =>
      p.reference === month && p.status === 'paid' && counts(p) && !dueIds.has(p.studentId));
    return due.reduce((sum, s) => sum + Number(s.monthlyFee), 0)
      + extra.reduce((sum, p) => sum + Number(p.amount), 0);
  }

  /* Base de comparação do mês anterior: mês já encerrado vale o que foi recebido
     (inclui quem saiu depois); mês em andamento ou futuro vale o projetado */
  function getPreviousRevenue(month) {
    const prev = utils.addMonths(month, -1);
    if (prev >= utils.getCurrentMonth()) return getProjectedRevenue(prev);
    return allPayments
      .filter(p => p.reference === prev && p.status === 'paid' && counts(p))
      .reduce((sum, p) => sum + Number(p.amount), 0);
  }

  function sumAmount(list) {
    return list.reduce((s, p) => s + (p.counted ? Number(p.amount) : 0), 0);
  }

  function paymentBadge(p) {
    if (p.counted) return utils.statusBadge(p.status);
    return counts(p)
      ? '<span class="badge badge--inactive" title="Venceria depois do término do contrato: não entra nas contas deste mês">Após o término</span>'
      : '<span class="badge badge--inactive" title="O aluno ainda não tinha começado: não entra nas contas deste mês">Antes do início</span>';
  }

  /* ====== Período ====== */
  function setPeriod(month) {
    currentMonth = month;
    if (periodLabel) periodLabel.textContent = utils.formatMonthYear(month);
    if (isTeacher) { HT.salario.render(month); return; }
    loadSummary();
    updateCharts();
    renderPayments();
    HT.saidas.render(month);
  }

  /* ====== Seções: Entradas e Saídas (a seção aberta fica no endereço: #saidas) ====== */
  function showSection() {
    const out = location.hash === '#saidas';
    const set = (id, on, cls) => document.getElementById(id).classList.toggle(cls, on);
    set('sectionIn',     out,  'd-none');
    set('addPaymentBtn', out,  'd-none');
    set('sectionOut',    !out, 'd-none');
    set('addPayoutBtn',  !out, 'd-none');
    set('showInBtn',     !out, 'prog-view-tab--active');
    set('showOutBtn',    out,  'prog-view-tab--active');
    document.getElementById('showInBtn').setAttribute('aria-pressed',  !out);
    document.getElementById('showOutBtn').setAttribute('aria-pressed', out);
  }

  const openSection = hash => () => { history.replaceState(null, '', hash); showSection(); };
  document.getElementById('showInBtn').addEventListener('click',  openSection('#entradas'));
  document.getElementById('showOutBtn').addEventListener('click', openSection('#saidas'));
  window.addEventListener('hashchange', showSection);
  showSection();

  document.getElementById('prevMonthBtn')?.addEventListener('click', () => setPeriod(utils.addMonths(currentMonth, -1)));
  document.getElementById('nextMonthBtn')?.addEventListener('click', () => setPeriod(utils.addMonths(currentMonth,  1)));

  /* ====== Resumo ====== */
  function loadSummary() {
    const payments = getMonthPayments(currentMonth);

    const totalPaid    = sumAmount(payments.filter(p => p.status === 'paid'));
    const totalPending = sumAmount(payments.filter(p => p.status === 'pending'));
    const totalOverdue = sumAmount(payments.filter(p => p.status === 'overdue'));
    const projected    = getProjectedRevenue(currentMonth);

    utils.setTextContent('finTotalMonth',   utils.formatCurrency(projected));
    utils.setTextContent('finPaidMonth',    utils.formatCurrency(totalPaid));
    utils.setTextContent('finPendingMonth', utils.formatCurrency(totalPending));
    utils.setTextContent('finOverdueMonth', utils.formatCurrency(totalOverdue));

    // Tendência: receita projetada do mês vs mês anterior
    const prevTotal = getPreviousRevenue(currentMonth);
    const trendEl   = document.getElementById('finTrendValue');
    const trendIcon = document.querySelector('.stat-trend i');
    if (trendEl && prevTotal > 0) {
      const pct = Math.round(((projected - prevTotal) / prevTotal) * 100);
      trendEl.textContent = `${Math.abs(pct)}%`;
      if (trendIcon) {
        trendIcon.className = pct >= 0 ? 'fa-solid fa-arrow-trend-up' : 'fa-solid fa-arrow-trend-down';
        trendIcon.style.color = pct >= 0 ? '#5BD39B' : 'var(--red-tint)';   // sobre o cartão navy
      }
    } else if (trendEl) {
      trendEl.textContent = '—';
    }
  }

  /* ====== Gráficos ====== */
  /* O canvas não lê variáveis CSS: busca o valor atual do token a cada desenho */
  function token(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function applyChartTheme() {
    Chart.defaults.font.family = "'Plus Jakarta Sans', sans-serif";
    Chart.defaults.color       = token('--text-secondary');
    if (revenueChart) {
      const { x, y } = revenueChart.options.scales;
      x.ticks.color = y.ticks.color = token('--text-secondary');
      y.grid.color  = token('--gray-200');
    }
  }

  /* Troca de tema com a página aberta */
  new MutationObserver(() => {
    if (typeof Chart === 'undefined') return;
    applyChartTheme();
    updateCharts();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  function initCharts() {
    if (typeof Chart !== 'undefined') applyChartTheme();
    initRevenueChart('revenueChart');
    initStatusChart();
  }

  function initRevenueChart(id) {
    const canvas = document.getElementById(id);
    if (!canvas || typeof Chart === 'undefined') return;

    const yearSel = document.getElementById(id + 'Year');
    const year    = chartYear;
    if (yearSel) {
      yearSel.innerHTML = [year-1, year, year+1].map(y =>
        `<option value="${y}"${y===year?' selected':''}>${y}</option>`).join('');
      yearSel.addEventListener('change', () => { chartYear = Number(yearSel.value); updateCharts(); });
    }

    const ctx = canvas.getContext('2d');
    revenueChart = new Chart(ctx, {
      type: 'bar',
      data: getRevenueData(year),
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: {
            beginAtZero: true,
            ticks: {
              callback: v => `R$ ${v.toLocaleString('pt-BR')}`,
              font: { size: 11 },
            },
            grid: { color: token('--gray-200') },
          },
          x: { ticks: { font: { size: 11 } }, grid: { display: false } },
        },
      },
    });
  }

  /* Total recebido no mês: mensalidades pagas ou, para o professor, o próprio salário */
  function receivedIn(ref) {
    if (isTeacher) return HT.salario.receivedIn(ref);
    return allPayments
      .filter(p => p.reference === ref && p.status === 'paid' && counts(p))
      .reduce((s, p) => s + Number(p.amount), 0);
  }

  function getRevenueData(year) {
    const months  = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
    const data    = months.map((_, i) => receivedIn(`${year}-${String(i+1).padStart(2,'0')}`));

    return {
      labels: months,
      datasets: [{
        data,
        backgroundColor: months.map((_, i) => {
          const thisMonth = i === new Date().getMonth() && year === new Date().getFullYear();
          return thisMonth ? token('--fill-brand') : `rgba(${token('--tint-rgb')}, .35)`;
        }),
        borderRadius: 6,
        borderSkipped: false,
      }],
    };
  }

  function initStatusChart() {
    const canvas = document.getElementById('statusChart');
    if (!canvas || typeof Chart === 'undefined') return;

    const ctx = canvas.getContext('2d');
    statusChart = new Chart(ctx, {
      type: 'doughnut',
      data: getStatusData(),
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '72%',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => ` ${ctx.label}: ${utils.formatCurrency(ctx.raw)}`,
            },
          },
        },
      },
    });

    renderStatusLegend();
  }

  function getStatusData() {
    const payments = getMonthPayments(currentMonth);
    const paid     = sumAmount(payments.filter(p => p.status === 'paid'));
    const pending  = sumAmount(payments.filter(p => p.status === 'pending'));
    const overdue  = sumAmount(payments.filter(p => p.status === 'overdue'));
    return {
      labels: ['Pago','Pendente','Em atraso'],
      datasets: [{
        data: [paid, pending, overdue],
        backgroundColor: ['--color-success', '--color-warning', '--color-danger'].map(token),
        borderWidth: 0,
        hoverOffset: 6,
      }],
    };
  }

  function renderStatusLegend() {
    const legendEl = document.getElementById('statusChartLegend');
    if (!legendEl) return;
    const payments = getMonthPayments(currentMonth);
    const items = [
      { label: 'Pago',       color: 'var(--color-success)', value: sumAmount(payments.filter(p => p.status === 'paid')) },
      { label: 'Pendente',   color: 'var(--color-warning)', value: sumAmount(payments.filter(p => p.status === 'pending')) },
      { label: 'Em atraso',  color: 'var(--color-danger)', value: sumAmount(payments.filter(p => p.status === 'overdue')) },
    ];
    legendEl.innerHTML = items.map(item => `
      <div class="legend-item">
        <div class="legend-dot" style="background:${item.color}"></div>
        <span class="legend-label">${item.label}</span>
        <span class="legend-value">${utils.formatCurrency(item.value)}</span>
      </div>`).join('');
  }

  function updateCharts() {
    if (revenueChart) {
      revenueChart.data = getRevenueData(chartYear);
      revenueChart.update();
    }
    if (statusChart) {
      statusChart.data = getStatusData();
      statusChart.update();
      renderStatusLegend();
    }
  }

  /* ====== Render Pagamentos ====== */
  function getFilteredPayments() {
    const q      = (document.getElementById('paymentSearch')?.value || '').toLowerCase();
    const status = document.getElementById('paymentStatusFilter')?.value || '';

    return getMonthPayments(currentMonth)
      .filter(p => {
        if (status && p.status !== status) return false;
        if (q) {
          const s = findStudent(p.studentId);
          if (!s || !s.name.toLowerCase().includes(q)) return false;
        }
        return true;
      });
  }

  function renderPayments() {
    if (viewMode === 'cards') renderCards();
    else                      renderTable();
  }

  /* Mensalidade prevista (sem registro) abre o registro; pagamento salvo abre a edição */
  function paymentActions(p) {
    return p.virtual ? `
        <button type="button" class="action-btn action-btn--pay" title="Registrar pagamento" aria-label="Registrar pagamento">
          <i class="fa-solid fa-circle-check"></i></button>` : anexo.button(p);
  }

  const paymentKey = p => p.virtual ? `data-student-id="${p.studentId}"` : `data-id="${p.id}"`;

  /* O card e a linha são clicáveis; este botão serve ao teclado */
  const paymentOpener = (p, text) =>
    `<button type="button" class="row-edit-btn" title="${p.virtual ? 'Registrar pagamento' : 'Editar pagamento'}">${text}</button>`;

  function onPaymentClick(e) {
    const card = e.target.closest('.payment-card');
    const add  = e.target.closest('.payment-card-add');
    if (add) { openPaymentForm(null, add.dataset.studentId); return; }
    /* Fora dos pagamentos do card só há o que abrir quando ele tem um só */
    const row = e.target.closest('.row-edit')
      || (card?.classList.contains('payment-card--single') && card.querySelector('.row-edit'));
    if (!row) return;
    const { id, studentId } = row.dataset;
    if (e.target.closest('.action-btn--file')) anexo.open(allPayments.find(p => p.id === id));
    else if (id) openPaymentForm(id);
    else openPaymentForm(null, studentId, 'paid');
  }
  document.getElementById('paymentCardsGrid')?.addEventListener('click', onPaymentClick);
  document.getElementById('paymentsTableBody')?.addEventListener('click', onPaymentClick);

  /* ---------- Cards ---------- */
  function renderCards() {
    const container = document.getElementById('paymentCardsGrid');
    const tableCard = document.getElementById('paymentsTableCard');
    if (container) container.style.display = '';
    if (tableCard) tableCard.style.display = 'none';

    const payments = getFilteredPayments();

    if (!container) return;

    if (!payments.length) {
      container.innerHTML = `
        <div class="empty-state">
          <i class="fa-solid fa-receipt empty-state-icon"></i>
          <p class="empty-state-title">Nenhum pagamento em ${utils.formatMonthYear(currentMonth)}</p>
          <button class="btn btn--primary" id="addFirstPaymentBtn">
            <i class="fa-solid fa-plus"></i> Registrar Pagamento</button>
        </div>`;
      document.getElementById('addFirstPaymentBtn')
        ?.addEventListener('click', () => openPaymentForm());
      return;
    }

    // Agrupar por aluno, em ordem alfabética
    const studentName = sid => findStudent(sid)?.name || '';
    const byStudent = {};
    payments.forEach(p => {
      if (!byStudent[p.studentId]) byStudent[p.studentId] = [];
      byStudent[p.studentId].push(p);
    });

    container.innerHTML = Object.entries(byStudent)
      .sort(([a], [b]) => studentName(a).localeCompare(studentName(b), 'pt-BR'))
      .map(([sid, plist]) => {
      const student = findStudent(sid);
      if (!student) return '';

      const rows = plist.map(p => `
        <div class="payment-record row-edit" ${paymentKey(p)}>
          <span class="payment-record-ref">${paymentOpener(p, utils.formatMonthYear(p.reference))}</span>
          <span class="payment-record-amount">${utils.formatCurrency(p.amount)}</span>
          ${paymentBadge(p)}
          <div class="payment-record-actions">${paymentActions(p)}</div>
        </div>`).join('');

      return `
        <div class="payment-card${plist.length === 1 ? ' payment-card--single' : ''}">
          <div class="payment-card-header">
            <div class="payment-card-avatar">${utils.getInitials(student.name)}</div>
            <div>
              <div class="payment-card-name">${student.name}</div>
              <div class="payment-card-fee">${student.monthlyFee ? utils.formatCurrency(student.monthlyFee)+'/mês' : ''}</div>
            </div>
          </div>
          <div class="payment-card-body">${rows}</div>
          <button class="payment-card-add" data-student-id="${sid}">
            <i class="fa-solid fa-plus"></i> Adicionar pagamento
          </button>
        </div>`;
    }).join('');
  }

  /* ---------- Tabela ---------- */
  function renderTable() {
    const container = document.getElementById('paymentCardsGrid');
    const tableCard = document.getElementById('paymentsTableCard');
    if (container) container.style.display = 'none';
    if (tableCard) tableCard.style.display = '';

    const filtered = getFilteredPayments();
    const sorted   = [...filtered].sort((a, b) => {
      let va, vb;
      if (sortField === 'student') {
        va = findStudent(a.studentId)?.name || '';
        vb = findStudent(b.studentId)?.name || '';
      } else if (sortField === 'reference') {
        va = a.reference; vb = b.reference;
      } else if (sortField === 'amount') {
        va = Number(a.amount); vb = Number(b.amount);
        return sortDir === 'asc' ? va - vb : vb - va;
      } else if (sortField === 'status') {
        va = a.status; vb = b.status;
      } else { va = a[sortField]||''; vb = b[sortField]||''; }
      const cmp = String(va).localeCompare(String(vb), 'pt-BR');
      return sortDir === 'asc' ? cmp : -cmp;
    });

    const total  = sorted.length;
    const pages  = Math.ceil(total / PAGE_SIZE) || 1;
    currentPage  = Math.min(currentPage, pages);
    const page   = sorted.slice((currentPage-1)*PAGE_SIZE, currentPage*PAGE_SIZE);

    const tbody = document.getElementById('paymentsTableBody');
    if (tbody) {
      tbody.innerHTML = !page.length
        ? `<tr class="empty-row"><td colspan="8"><div class="empty-state">
            <i class="fa-solid fa-receipt empty-state-icon"></i><p>Nenhum pagamento</p></div></td></tr>`
        : page.map(p => {
            const s = findStudent(p.studentId);
            return `
              <tr class="row-edit" ${paymentKey(p)}>
                <td>${paymentOpener(p, s?.name || '—')}</td>
                <td>${utils.formatMonthYear(p.reference)}</td>
                <td>${utils.formatCurrency(p.amount)}</td>
                <td class="text-small text-muted">${p.dueDate ? utils.formatDate(p.dueDate) : '—'}</td>
                <td>${paymentBadge(p)}</td>
                <td class="text-small text-muted">${p.paidDate ? utils.formatDate(p.paidDate) : '—'}</td>
                <td class="text-small text-muted">${utils.formatMethod(p.method)}</td>
                <td>
                  <div class="table-row-actions">${paymentActions(p)}</div>
                </td>
              </tr>`;
          }).join('');
    }

    // Paginação
    const info    = document.getElementById('paymentPaginationInfo');
    const pagesEl = document.getElementById('payPaginationPages');
    const prev    = document.getElementById('payPrevPage');
    const next    = document.getElementById('payNextPage');
    if (info)   info.textContent = total ? `${(currentPage-1)*PAGE_SIZE+1}–${Math.min(currentPage*PAGE_SIZE,total)} de ${total}` : '';
    if (prev)   prev.disabled = currentPage <= 1;
    if (next)   next.disabled = currentPage >= pages;
    if (pagesEl) {
      pagesEl.innerHTML = Array.from({length: Math.min(pages,7)}, (_,i) => {
        const p = i+1;
        return `<button class="page-btn${p===currentPage?' page-btn--active':''}" data-page="${p}">${p}</button>`;
      }).join('');
      pagesEl.querySelectorAll('.page-btn').forEach(btn =>
        btn.addEventListener('click', () => { currentPage=+btn.dataset.page; renderTable(); }));
    }
  }

  document.getElementById('payPrevPage')?.addEventListener('click', () => { currentPage--; renderTable(); });
  document.getElementById('payNextPage')?.addEventListener('click', () => { currentPage++; renderTable(); });

  /* Ordenação tabela */
  document.querySelectorAll('#paymentsTable .sortable').forEach(th => {
    th.addEventListener('click', () => {
      const f = th.dataset.sort;
      if (sortField === f) sortDir = sortDir==='asc'?'desc':'asc';
      else { sortField=f; sortDir='asc'; }
      currentPage=1;
      renderTable();
    });
  });

  /* Filtros */
  document.getElementById('paymentSearch')
    ?.addEventListener('input', utils.debounce(() => { currentPage=1; renderPayments(); }, 300));
  document.getElementById('paymentStatusFilter')
    ?.addEventListener('change', () => { currentPage=1; renderPayments(); });

  /* Toggle de visualização */
  document.getElementById('viewCards')?.addEventListener('click', () => {
    viewMode = 'cards';
    document.getElementById('viewCards')?.classList.add('view-toggle-btn--active');
    document.getElementById('viewTable')?.classList.remove('view-toggle-btn--active');
    renderPayments();
  });
  document.getElementById('viewTable')?.addEventListener('click', () => {
    viewMode = 'table';
    document.getElementById('viewTable')?.classList.add('view-toggle-btn--active');
    document.getElementById('viewCards')?.classList.remove('view-toggle-btn--active');
    renderPayments();
  });

  /* ====== Modal Pagamento ====== */
  /* Sugere valor, mês e vencimento; quem ainda não começou já vai para o mês de início */
  function fillFromStudent(s) {
    if (!s) return;
    const start = (s.contractStart || '').slice(0, 7);
    const month = start > currentMonth ? start : currentMonth;
    if (s.monthlyFee) utils.setInputValue('paymentAmount', s.monthlyFee);
    utils.setInputValue('paymentReference', month);
    utils.setInputValue('paymentDueDate',   dueDateFor(s, month));
  }

  function openPaymentForm(paymentId = null, preStudentId = null, preStatus = 'pending') {
    const form = document.getElementById('paymentForm');
    if (!form) return;
    form.reset();

    const payment = paymentId ? allPayments.find(p => p.id === paymentId) : null;
    document.getElementById('paymentId').value = payment?.id || '';
    document.getElementById('paymentModalTitle').textContent = payment ? 'Editar Pagamento' : 'Novo Pagamento';

    // Popular select de alunos
    const sel = document.getElementById('paymentStudent');
    sel.innerHTML = '<option value="">Selecione o aluno</option>'
      + allStudents.map(s =>
          `<option value="${s.id}"${(payment?.studentId||preStudentId)===s.id?' selected':''}>${s.name}</option>`
        ).join('');

    if (payment) {
      utils.setInputValue('paymentReference', payment.reference);
      utils.setInputValue('paymentAmount',    payment.amount);
      utils.setInputValue('paymentDueDate',   payment.dueDate);
      utils.setInputValue('paymentStatus',    payment.status === 'paid' ? 'paid' : 'pending');
      utils.setInputValue('paymentDate',      payment.paidDate || '');
      const methodRadio = document.querySelector(`#paymentForm input[name="method"][value="${payment.method}"]`);
      if (methodRadio) methodRadio.checked = true;
      utils.setInputValue('paymentNotes', payment.notes);
    } else {
      utils.setInputValue('paymentReference', currentMonth);
      utils.setInputValue('paymentStatus',    preStatus);
      if (preStatus === 'paid') utils.setInputValue('paymentDate', utils.getCurrentDate());
      if (preStudentId) fillFromStudent(findStudent(preStudentId));
    }

    paymentPdf.set(payment);
    document.getElementById('paymentDelete').hidden = !payment;

    // Autocompletar ao trocar aluno
    sel.addEventListener('change', () => {
      const sid = sel.value;
      if (!sid || payment) return;
      fillFromStudent(findStudent(sid));
    });

    modals.open('paymentModalOverlay');
  }

  document.getElementById('addPaymentBtn')?.addEventListener('click', () => openPaymentForm());
  document.getElementById('paymentModalCancel')?.addEventListener('click', () => modals.close('paymentModalOverlay'));
  document.getElementById('paymentModalClose')?.addEventListener('click', () => modals.close('paymentModalOverlay'));

  document.getElementById('paymentForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const sid    = document.getElementById('paymentStudent').value;
    const ref    = document.getElementById('paymentReference').value;
    const amount = document.getElementById('paymentAmount').value;
    let valid = true;

    document.getElementById('paymentStudentError').textContent = '';
    document.getElementById('paymentRefError').textContent     = '';
    document.getElementById('paymentAmountError').textContent  = '';

    if (!sid)    { document.getElementById('paymentStudentError').textContent = 'Selecione o aluno.'; valid=false; }
    if (!ref)    { document.getElementById('paymentRefError').textContent     = 'Informe a referência.'; valid=false; }
    if (!amount) { document.getElementById('paymentAmountError').textContent  = 'Informe o valor.'; valid=false; }
    if (!valid)  return;

    const method   = document.querySelector('#paymentForm input[name="method"]:checked')?.value || '';
    const id       = document.getElementById('paymentId').value;
    /* Só "pago" é gravado manualmente; atraso é calculado pelo vencimento */
    const status   = document.getElementById('paymentStatus').value === 'paid' ? 'paid' : 'pending';
    const paidDate = document.getElementById('paymentDate').value || null;

    /* Travado enquanto envia o PDF e grava: sem registro em dobro */
    const saveBtn = document.getElementById('savePaymentBtn');
    if (saveBtn.disabled) return;
    saveBtn.disabled = true;
    saveBtn.classList.add('is-loading');

    try {
      await storage.savePayment({
        id:        id || undefined,
        studentId: sid,
        reference: ref,
        amount:    Number(amount),
        dueDate:   document.getElementById('paymentDueDate').value || null,
        status,
        paidDate:  status === 'paid' ? (paidDate || utils.getCurrentDate()) : paidDate,
        method,
        notes:     document.getElementById('paymentNotes').value || '',
        ...paymentPdf.value(),
      });

      modals.close('paymentModalOverlay');
      utils.showToast(id ? 'Pagamento atualizado!' : 'Pagamento registrado!', 'success');
      allPayments = await storage.getPayments();
      loadSummary();
      updateCharts();
      renderPayments();
    } catch (err) {
      utils.showToast('Erro ao salvar pagamento. Tente novamente.', 'error');
      console.error(err);
    } finally {
      saveBtn.disabled = false;
      saveBtn.classList.remove('is-loading');
    }
  });

  /* ====== Excluir ====== */
  function askDelete(message, action) {
    pendingDelete = action;
    utils.setTextContent('deleteConfirmDesc', message);
    modals.open('deleteConfirmOverlay');
  }

  function confirmDelete(id) {
    const hasPdf = allPayments.find(p => p.id === id)?.filePath;
    askDelete(`Tem certeza que deseja excluir este pagamento?${hasPdf ? ' A nota fiscal anexada também será apagada.' : ''}`, async () => {
      await storage.deletePayment(id);
      modals.close('paymentModalOverlay');
      utils.showToast('Pagamento excluído.', 'warning');
      allPayments = await storage.getPayments();
      loadSummary();
      updateCharts();
      renderPayments();
    });
  }

  document.getElementById('paymentDelete')?.addEventListener('click', () =>
    confirmDelete(document.getElementById('paymentId').value));

  document.getElementById('deleteConfirm')?.addEventListener('click', async () => {
    if (!pendingDelete) return;
    const action  = pendingDelete;
    pendingDelete = null;
    try {
      await action();
      modals.close('deleteConfirmOverlay');
    } catch (err) {
      pendingDelete = action;
      utils.showToast('Erro ao excluir. Tente novamente.', 'error');
      console.error(err);
    }
  });

  document.getElementById('deleteCancel')?.addEventListener('click', () => {
    modals.close('deleteConfirmOverlay');
    pendingDelete = null;
  });

  /* ====== Init ====== */
  isTeacher = (await storage.getContext()).role === 'teacher';
  if (isTeacher) {
    setPeriod(currentMonth);      // o mês aparece enquanto os dados carregam
    await HT.salario.init();
    setPeriod(currentMonth);
    if (typeof Chart !== 'undefined') applyChartTheme();
    initRevenueChart('salaryChart');
    return;
  }

  await load();
  setPeriod(currentMonth);
  initCharts();
  HT.saidas.init(allStudents, askDelete);
});
