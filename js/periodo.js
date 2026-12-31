/* ==========================================================================
   PERIODO.JS — Campo único de período (data de início e de fim)
   Um clique marca o início, o outro marca o fim. Dois meses lado a lado no
   computador, um no celular; embaixo, os meses do ano à vista escolhem o mês inteiro.
   As datas são textos AAAA-MM-DD.
   ========================================================================== */

window.HT = window.HT || {};

HT.periodo = (() => {

  const { utils } = HT;
  const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const MONTHS   = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const lastDay  = month => { const [y, m] = month.split('-').map(Number); return utils.toLocalDate(new Date(y, m, 0)); };
  const monthRange = month => ({ from: `${month}-01`, to: lastDay(month) });
  const addDays  = (date, n) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + n); return utils.toLocalDate(d); };

  /* btn: botão que mostra o período; onChange({ from, to }) só roda quando a escolha termina */
  function create(btn, { from, to, onChange }) {
    let value = { from, to };
    let start = null;        // início já clicado, esperando o fim
    let month;               // primeiro mês à vista
    let closing = false;     // clique no próprio botão com o calendário aberto: só fecha

    const label = document.createElement('span');
    btn.innerHTML = '<i class="fa-regular fa-calendar" aria-hidden="true"></i>';
    btn.append(label);
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');

    const pop = document.createElement('div');
    pop.className = 'periodo';
    pop.popover   = 'auto';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Escolher período');
    pop.innerHTML = `
      <div class="periodo-head">
        <button type="button" class="periodo-nav" data-nav="-1" aria-label="Mês anterior"><i class="fa-solid fa-chevron-left"></i></button>
        <div class="periodo-year">
          <button type="button" class="periodo-nav" data-nav="-12" aria-label="Ano anterior"><i class="fa-solid fa-angles-left"></i></button>
          <strong aria-live="polite"></strong>
          <button type="button" class="periodo-nav" data-nav="12" aria-label="Próximo ano"><i class="fa-solid fa-angles-right"></i></button>
        </div>
        <button type="button" class="periodo-nav" data-nav="1" aria-label="Próximo mês"><i class="fa-solid fa-chevron-right"></i></button>
      </div>
      <div class="periodo-months"></div>
      <div class="periodo-shortcuts">
        ${MONTHS.map((m, i) => `<button type="button" data-month="${String(i + 1).padStart(2, '0')}">${m}</button>`).join('')}
      </div>`;
    document.body.append(pop);
    const months = pop.querySelector('.periodo-months');
    const year   = pop.querySelector('.periodo-year strong');
    const isOpen = () => pop.matches(':popover-open');

    function showValue() {
      const { from, to } = value;
      const sameYear = from.slice(0, 4) === to.slice(0, 4);   // o ano aparece uma vez só
      label.textContent = (from === to ? '' : `${sameYear ? utils.formatDate(from).slice(0, 5) : utils.formatDate(from)} – `) + utils.formatDate(to);
      btn.setAttribute('aria-label', `Período: ${label.textContent}`);
    }

    function monthHtml(m) {
      const blanks = new Date(`${m}-01T12:00:00`).getDay();
      const total  = Number(lastDay(m).slice(8));
      const today  = utils.getCurrentDate();
      const days   = Array.from({ length: total }, (_, i) => {
        const date = `${m}-${String(i + 1).padStart(2, '0')}`;
        return `<button type="button" class="periodo-day${date === today ? ' periodo-day--today' : ''}" data-date="${date}"
          aria-label="${i + 1} de ${utils.formatMonthYear(m)}">${i + 1}</button>`;
      }).join('');
      return `
        <div class="periodo-month">
          <h4>${utils.formatMonthYear(m)}</h4>
          <div class="periodo-grid">
            ${WEEKDAYS.map(d => `<abbr title="${d}">${d[0]}</abbr>`).join('')}
            ${'<span></span>'.repeat(blanks)}${days}
          </div>
        </div>`;
    }

    function draw() {
      months.innerHTML = monthHtml(month) + monthHtml(utils.addMonths(month, 1));
      year.textContent = month.slice(0, 4);
      paint();
    }

    /* Pinta o intervalo; com só o início marcado, acompanha o dia sob o cursor */
    function paint(hover = '') {
      const a = start || value.from;
      const b = start ? (hover > start ? hover : start) : value.to;
      pop.querySelectorAll('[data-month]').forEach(btn => {
        const range = monthRange(`${year.textContent}-${btn.dataset.month}`);
        btn.setAttribute('aria-pressed', !start && range.from === value.from && range.to === value.to);
      });
      months.querySelectorAll('.periodo-day').forEach(day => {
        const d = day.dataset.date;
        const edge = !!a && (d === a || d === b);
        day.classList.toggle('periodo-day--in',    !!a && d >= a && d <= b);
        day.classList.toggle('periodo-day--start', !!a && d === a);
        day.classList.toggle('periodo-day--end',   !!a && d === b);
        day.setAttribute('aria-pressed', edge);
      });
    }

    function place() {
      const b = btn.getBoundingClientRect();
      const below = b.bottom + 6;
      const fits  = below + pop.offsetHeight <= innerHeight - 8;
      pop.style.left = `${Math.max(8, Math.min(b.left, document.documentElement.clientWidth - pop.offsetWidth - 8))}px`;
      pop.style.top  = `${fits ? below : Math.max(8, Math.min(b.top - 6 - pop.offsetHeight, innerHeight - 8 - pop.offsetHeight))}px`;
    }

    function apply(range) {
      value = range;
      start = null;
      showValue();
      pop.hidePopover();
      btn.focus({ preventScroll: true });
      onChange(value);
    }

    function pick(date) {
      /* Fim antes do início: a data clicada vira o novo início */
      if (start && date >= start) { apply({ from: start, to: date }); return; }
      start = date;
      paint();
    }

    function focusDay(date) {
      const m = date.slice(0, 7);
      const isVisible = () => months.querySelector(`[data-date="${date}"]`)?.offsetParent;
      if (!isVisible()) { month = m; draw(); }
      months.querySelector(`[data-date="${date}"]`).focus();
      paint(date);
    }

    document.addEventListener('pointerdown', e => { closing = isOpen() && btn.contains(e.target); });

    btn.addEventListener('click', () => {
      if (closing) { closing = false; return; }
      start = null;
      month = value.from.slice(0, 7);
      pop.showPopover();
      draw();
      place();
    });

    pop.addEventListener('toggle', e => btn.setAttribute('aria-expanded', e.newState === 'open'));

    pop.addEventListener('click', e => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.date) pick(t.dataset.date);
      if (t.dataset.nav)  { month = utils.addMonths(month, Number(t.dataset.nav)); draw(); place(); }
      if (t.dataset.month) apply(monthRange(`${year.textContent}-${t.dataset.month}`));
    });

    months.addEventListener('pointerover', e => {
      const date = e.target.closest('.periodo-day')?.dataset.date;
      if (start && date) paint(date);
    });

    /* Setas andam pelos dias, inclusive de um mês para o outro */
    months.addEventListener('keydown', e => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      const date = e.target.dataset.date;
      if (!step || !date) return;
      e.preventDefault();
      focusDay(addDays(date, step));
    });

    ['scroll', 'resize'].forEach(type =>
      window.addEventListener(type, () => { if (isOpen()) place(); }, { capture: true, passive: true }));

    showValue();
    return { get value() { return value; } };
  }

  return { create, monthRange };
})();
