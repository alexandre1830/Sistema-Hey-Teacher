/* ==========================================================================
   UTILS.JS — Funções utilitárias globais
   ========================================================================== */

window.HT = window.HT || {};

HT.utils = (() => {

  /* ---------- ID ---------- */
  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /* ---------- Datas ---------- */
  /* Data no fuso do usuário (YYYY-MM-DD). Não usar toISOString() para isso: ele
     converte para UTC e, no Brasil, vira o dia seguinte a partir das 21h.
     Aceita Date ou timestamp do banco (ex.: created_at) */
  function toLocalDate(value) {
    const d = new Date(value);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getCurrentDate() {
    return toLocalDate(new Date());
  }

  function getCurrentMonth() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
  }

  function formatMonthYear(monthStr) {
    if (!monthStr) return '—';
    const [y, m] = monthStr.split('-');
    const months = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
                    'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
    return `${months[parseInt(m, 10) - 1]} ${y}`;
  }

  function parseMonthYear(monthStr) {
    const [y, m] = monthStr.split('-').map(Number);
    return { year: y, month: m };
  }

  function addMonths(monthStr, delta) {
    const [y, m] = monthStr.split('-').map(Number);
    const date = new Date(y, m - 1 + delta, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  function lastDayOfMonth(month) {
    const [y, m] = month.split('-').map(Number);
    return new Date(y, m, 0).getDate();
  }

  /* Vencimento no mês: dia de vencimento do aluno (limitado ao último dia do mês);
     sem dia definido, vence no último dia do mês. Nunca antes do início do aluno */
  function dueDateFor(student, month) {
    const last = lastDayOfMonth(month);
    const day  = Math.min(Number(student.payDay) || last, last);
    const due  = `${month}-${String(day).padStart(2, '0')}`;
    const start = student.contractStart || '';
    return start.startsWith(month) && due < start ? start : due;
  }

  function isOverdue(dueDateStr, status) {
    if (status === 'paid') return false;
    if (!dueDateStr) return false;
    return dueDateStr < getCurrentDate();
  }

  /* ---------- Formatação ---------- */
  function formatCurrency(amount) {
    if (amount === null || amount === undefined || amount === '') return '—';
    return Number(amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function formatPhone(phone) {
    if (!phone) return '—';
    const digits = phone.replace(/\D/g, '');
    if (digits.length === 11)
      return `(${digits.slice(0,2)}) ${digits.slice(2,7)}-${digits.slice(7)}`;
    if (digits.length === 10)
      return `(${digits.slice(0,2)}) ${digits.slice(2,6)}-${digits.slice(6)}`;
    return phone;
  }

  const DAYS = {
    monday:    'Segunda-feira',
    tuesday:   'Terça-feira',
    wednesday: 'Quarta-feira',
    thursday:  'Quinta-feira',
    friday:    'Sexta-feira',
    saturday:  'Sábado',
    sunday:    'Domingo',
  };

  const DAYS_SHORT = {
    monday: 'Seg', tuesday: 'Ter', wednesday: 'Qua',
    thursday: 'Qui', friday: 'Sex', saturday: 'Sáb', sunday: 'Dom',
  };

  // Mapeamento de dia da semana (JS): 0=Dom,1=Seg,...,6=Sáb
  const DAY_NUMBERS = {
    sunday:0, monday:1, tuesday:2, wednesday:3,
    thursday:4, friday:5, saturday:6,
  };

  function formatDay(day)      { return DAYS[day] || day || '—'; }
  function formatDayShort(day) { return DAYS_SHORT[day] || day || '—'; }
  function getDayNumber(day)   { return DAY_NUMBERS[day] ?? -1; }

  const LEVELS = {
    'beginner':          'Beginner (A1)',
    'elementary':        'Elementary (A2)',
    'intermediate':      'Intermediate (B1)',
    'upper-intermediate':'Upper Intermediate (B2)',
    'advanced':          'Advanced (C1)',
    'proficient':        'Proficient (C2)',
  };

  const LEVELS_SHORT = {
    'beginner':          'A1',
    'elementary':        'A2',
    'intermediate':      'B1',
    'upper-intermediate':'B2',
    'advanced':          'C1',
    'proficient':        'C2',
  };

  function formatLevel(level) { return LEVELS[level] || level || '—'; }
  function formatLevelShort(level) { return LEVELS_SHORT[level] || ''; }

  /* Progresso do aluno só no nível atual dele. Uma categoria do currículo é do
     nível quando o nome começa com o código ("A2", "A2 — Elementary").
     getLatest(contentId) devolve o registro mais recente daquele conteúdo.
     label já vem pronto para os níveis que ainda não têm conteúdos. */
  function levelProgress(level, categories, contents, getLatest) {
    const code  = formatLevelShort(level);
    const ids   = new Set(categories
      .filter(c => code && c.name.trim().toUpperCase().startsWith(code)).map(c => c.id));
    const items = contents.filter(c => ids.has(c.categoryId));
    const total = items.length;
    const done  = items.filter(i => getLatest(i.id)?.status === 'realizado').length;
    const pct   = total ? Math.round((done / total) * 100) : 0;
    const label = total ? `${done} de ${total} realizados · ${pct}%`
      : code ? `Nível ${code} ainda sem conteúdos no currículo`
      : 'Aluno sem nível definido';
    return { code, done, total, pct, label };
  }

  const STATUSES = {
    present:   'Presente',
    absent:    'Ausente',
    justified: 'Falta justificada',
    paid:      'Pago',
    pending:   'Pendente',
    overdue:   'Em atraso',
  };

  function formatStatus(status) { return STATUSES[status] || status || '—'; }

  const METHODS = {
    pix:      'PIX',
    cash:     'Dinheiro',
    transfer: 'Transferência',
    card:     'Cartão',
  };

  function formatMethod(method) { return METHODS[method] || method || '—'; }

  function getInitials(name) {
    if (!name) return '?';
    return name.trim().split(/\s+/)
      .slice(0, 2)
      .map(w => w[0].toUpperCase())
      .join('');
  }

  /* Junta os registros de frequência (um por aluno) em aulas: mesma turma e mesma data
     formam uma só. Aluno repetido no mesmo dia indica uma segunda aula da turma, e
     reposição nunca se mistura com a aula normal. Registro sem turma é uma aula individual. */
  function groupLessons(records) {
    const lessons = [];
    const byDay   = new Map();
    const ordered = [...records].sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
    for (const r of ordered) {
      const dayKey   = r.classId + r.date + (r.makeupFor ? '+' : '');
      const day      = r.classId ? byDay.get(dayKey) || [] : [];
      const existing = day.find(l => !l.records.some(x => x.studentId === r.studentId));
      if (existing) { existing.records.push(r); continue; }
      const lesson = { key: r.id, classId: r.classId, date: r.date, records: [r] };
      lessons.push(lesson);
      if (r.classId) byDay.set(dayKey, [...day, lesson]);
    }
    return lessons;
  }

  /* Reposições em aberto: aulas que não aconteceram porque todos os alunos avisaram
     (só faltas justificadas) e que ainda não têm a reposição registrada.
     Em turma, se alguém participou, a aula foi dada e não há o que repor */
  function openMakeups(records) {
    const done = new Set(records.map(r => r.makeupFor).filter(Boolean));
    return groupLessons(records).filter(l =>
      l.records.every(r => r.status === 'justified') && !l.records.some(r => done.has(r.id)));
  }

  /* O pagamento só entra nas contas a partir do mês de início do aluno
     (matrícula feita antes não conta; sem data de início, não há restrição) */
  function countsInFinances(payment, student) {
    return !!student && payment.reference >= (student.contractStart || '').slice(0, 7);
  }

  /* ---------- Texto digitado dentro de HTML ---------- */
  function escapeHtml(text) {
    return String(text ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  }

  /* ---------- Badge HTML ---------- */
  function statusBadge(status) {
    const label = formatStatus(status);
    return `<span class="badge badge--${status}">${label}</span>`;
  }

  function levelBadge(level) {
    const label = formatLevel(level);
    return `<span class="level-badge level-badge--${level}">${label}</span>`;
  }

  /* ---------- Toast ---------- */
  let toastContainer = null;

  function showToast(message, type = 'default') {
    if (!toastContainer) {
      toastContainer = document.createElement('div');
      toastContainer.className = 'toast-container';
      document.body.appendChild(toastContainer);
    }

    const icons = {
      success: 'fa-circle-check',
      error:   'fa-circle-xmark',
      warning: 'fa-triangle-exclamation',
      default: 'fa-circle-info',
    };

    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    toast.innerHTML = `
      <i class="fa-solid ${icons[type] || icons.default} toast-icon"></i>
      <span class="toast-message">${message}</span>
      <button class="toast-close" aria-label="Fechar">
        <i class="fa-solid fa-xmark"></i>
      </button>`;

    toastContainer.appendChild(toast);

    toast.querySelector('.toast-close').addEventListener('click', () => removeToast(toast));

    setTimeout(() => removeToast(toast), 4000);
  }

  function removeToast(toast) {
    toast.style.animation = 'fadeIn .2s reverse both';
    setTimeout(() => toast.remove(), 200);
  }

  /* ---------- Debounce ---------- */
  function debounce(fn, delay = 300) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

  /* ---------- DOM helpers ---------- */
  function qs(selector, context = document)  { return context.querySelector(selector); }
  function qsa(selector, context = document) { return [...context.querySelectorAll(selector)]; }

  function setTextContent(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function setInputValue(id, value) {
    const el = document.getElementById(id);
    if (el) el.value = value ?? '';
  }

  function getInputValue(id) {
    const el = document.getElementById(id);
    return el ? el.value.trim() : '';
  }

  function show(el) { if (el) el.classList.remove('d-none'); }
  function hide(el) { if (el) el.classList.add('d-none'); }
  function toggle(el, condition) { condition ? show(el) : hide(el); }

  /* ---------- Exportar ---------- */
  return {
    generateId, toLocalDate, getCurrentDate, getCurrentMonth,
    formatDate, formatMonthYear, parseMonthYear, addMonths, lastDayOfMonth, dueDateFor, isOverdue,
    formatCurrency, formatPhone, formatDay, formatDayShort, getDayNumber,
    formatLevel, formatLevelShort, levelProgress, formatStatus, formatMethod, getInitials,
    groupLessons, openMakeups, countsInFinances,
    escapeHtml, statusBadge, levelBadge, showToast,
    debounce, qs, qsa, setTextContent, setInputValue, getInputValue,
    show, hide, toggle,
  };
})();
