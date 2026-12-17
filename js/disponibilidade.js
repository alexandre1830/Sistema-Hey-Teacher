/* ==========================================================================
   DISPONIBILIDADE.JS — Horários livres, ocupados e com aula de cada professor
   As aulas vêm dos horários das turmas e dos alunos; livre e ocupado, do que o
   próprio professor informou. Se coincidirem, vale nesta ordem:
   aula > horário de um dia só > horário de toda semana.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', async () => {

  const { utils, storage, modals, calendar } = HT;
  const $ = id => document.getElementById(id);

  const DAYS  = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const LABEL = { free: 'Livre', busy: 'Ocupado' };
  const OPEN  = '06:00';   // janela do calendário, a mesma do Dashboard
  const CLOSE = '23:00';

  let ctx, students, classes;
  let teacherId;            // de quem é a agenda na tela
  let blocks  = [];         // horários informados por ele
  let editing = null;       // bloco aberto no formulário (null = novo)
  let fc;

  const isOwn = () => teacherId === ctx.uid;

  /* ====== Horas ====== */
  const toMin  = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const toTime = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

  function formatHours(min) {
    const h = Math.floor(min / 60), m = min % 60;
    return m ? `${h ? `${h} h ` : ''}${m} min` : `${h} h`;
  }

  /* O que sobra do intervalo [início, fim] depois de tirar os outros */
  function subtract(interval, others) {
    return others.reduce((parts, [from, to]) => parts.flatMap(([a, b]) =>
      to <= a || from >= b ? [[a, b]] : [[a, from], [to, b]].filter(([x, y]) => y > x)), [interval]);
  }

  /* ====== Eventos do período na tela ====== */

  /* Turma ou aluno sem professor designado é do admin */
  function lessonsOf(range) {
    const mine = x => ctx.role === 'teacher' || (x.teacherId || ctx.uid) === teacherId;
    return calendar.buildEvents(students.filter(s => s.classId || mine(s)), classes.filter(mine), range);
  }

  function buildEvents(start, end) {
    const last    = new Date(end);
    last.setDate(last.getDate() - 1);
    const lessons = lessonsOf({ start, end: last });
    const events  = lessons.map(ev => ({ ...ev, interactive: false }));
    const totals  = { lesson: 0, free: 0, busy: 0 };

    for (const d = new Date(start); d <= last; d.setDate(d.getDate() + 1)) {
      const date  = utils.toLocalDate(d);
      const taken = lessons.filter(l => l.start.startsWith(date))
        .map(l => [toMin(l.start.slice(11)), toMin(l.end.slice(11))]);
      const once   = blocks.filter(b => b.date === date);
      const weekly = blocks.filter(b => b.weekday === d.getDay());
      totals.lesson += taken.reduce((sum, [a, b]) => sum + b - a, 0);

      const add = (b, others) => subtract([toMin(b.start), toMin(b.end)], others).forEach(([from, to]) => {
        totals[b.status] += to - from;
        events.push({
          title: LABEL[b.status],
          start: `${date}T${toTime(from)}:00`,
          end:   `${date}T${toTime(to)}:00`,
          classNames: [`avail-event--${b.status}`, isOwn() ? 'avail-event--own' : ''],
          backgroundColor: 'transparent',
          interactive: isOwn(),
          extendedProps: { block: b },
        });
      });
      once.forEach(b => add(b, taken));
      weekly.forEach(b => add(b, [...taken, ...once.map(o => [toMin(o.start), toMin(o.end)])]));
    }

    utils.setTextContent('totalLesson', formatHours(totals.lesson));
    utils.setTextContent('totalFree',   formatHours(totals.free));
    utils.setTextContent('totalBusy',   formatHours(totals.busy));
    return events;
  }

  function whenText(b) {
    return b.date ? `Só em ${utils.formatDate(b.date)}` : `${utils.formatDay(DAYS[b.weekday])}, toda semana`;
  }

  /* ====== Calendário ====== */
  function initCalendar() {
    const small = innerWidth < 768;
    const view  = small ? 'timeGridDay' : 'timeGridWeek';

    fc = new FullCalendar.Calendar($('availabilityCalendar'), {
      locale: 'pt-br',
      initialView: view,
      headerToolbar: { left: 'prev,next today', center: 'title', right: '' },
      contentHeight: 'auto',
      allDaySlot: false,
      slotMinTime: OPEN,
      slotMaxTime: CLOSE,
      nowIndicator: true,
      selectMirror: true,
      longPressDelay: 300,
      events: (info, done) => done(buildEvents(info.start, info.end)),
      /* Arrastar vale dentro de um dia só */
      selectAllow: ({ start, end }) => utils.toLocalDate(start) === utils.toLocalDate(end),
      select({ start, end }) {
        const from = start.getHours() * 60 + start.getMinutes();
        const to   = end.getHours() * 60 + end.getMinutes();
        openForm(null, {
          date: utils.toLocalDate(start),
          start: toTime(from),
          /* Um clique marca só meia hora: sugere uma hora */
          end: toTime(to - from <= 30 ? Math.min(from + 60, toMin(CLOSE)) : to),
        });
        fc.unselect();
      },
      eventClick({ event }) {
        const { block } = event.extendedProps;
        if (block) { if (isOwn()) openForm(block); return; }
        const hour = d => toTime(d.getHours() * 60 + d.getMinutes());
        utils.showToast(`Aula: ${utils.escapeHtml(event.title)}, das ${hour(event.start)} às ${hour(event.end)}`);
      },
      eventDidMount({ el, event }) {
        const { block } = event.extendedProps;
        el.title = block ? `${event.title} · ${whenText(block)}` : event.title;
      },
    });
    fc.render();

    const buttons = document.querySelectorAll('.view-btn');
    const mark = name => buttons.forEach(b => {
      b.classList.toggle('view-btn--active', b.dataset.view === name);
      b.setAttribute('aria-pressed', b.dataset.view === name);
    });
    mark(view);
    buttons.forEach(b => b.addEventListener('click', () => {
      fc.changeView(b.dataset.view);
      mark(b.dataset.view);
    }));
  }

  /* Troca de agenda: nas dos outros, o admin só consulta */
  async function loadTeacher(id) {
    const list = await storage.getAvailability(id);
    if ($('availabilityTeacher').value && $('availabilityTeacher').value !== id) return;   // já escolheu outro
    teacherId = id;
    blocks    = list;
    $('addAvailabilityBtn').hidden = !isOwn();
    $('availabilityCalendar').classList.toggle('avail-calendar--own', isOwn());
    $('availabilityHint').textContent = isOwn()
      ? (matchMedia('(pointer: coarse)').matches
        ? 'Toque e segure em um horário, ou use o botão de adicionar. Para alterar, toque no bloco.'
        : 'Clique em um horário, ou arraste para marcar um período maior. Para alterar, clique no bloco.')
      : 'Somente leitura: quem informa os horários é o professor. Espaço em branco é horário ainda não informado.';
    if (fc) {
      fc.setOption('selectable', isOwn());
      fc.refetchEvents();
    }
  }

  async function reload() {
    blocks = await storage.getAvailability(teacherId);
    fc.refetchEvents();
  }

  /* ====== Formulário ====== */
  const radio    = name => document.querySelector(`input[name="${name}"]:checked`).value;
  const setRadio = (name, value) => { document.querySelector(`input[name="${name}"][value="${value}"]`).checked = true; };
  const showError = msg => { $('availabilityError').textContent = msg; };

  $('availDays').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(n => `
    <label class="radio-label"><input type="checkbox" class="radio-input" value="${n}" aria-label="${utils.formatDay(DAYS[n])}" /><span>${utils.formatDayShort(DAYS[n])}</span></label>`).join('');
  const dayInputs = [...$('availDays').querySelectorAll('input')];

  function syncRepeat() {
    const weekly = radio('availRepeat') === 'weekly';
    $('availDaysGroup').hidden = !weekly;
    $('availDateGroup').hidden = weekly;
  }

  /* block: editar; preset: dia e horas marcados no calendário */
  function openForm(block, preset = {}) {
    editing = block;
    const date = preset.date || utils.toLocalDate(fc.getDate());
    const day  = new Date(`${date}T12:00:00`).getDay();

    $('availabilityModalTitle').textContent = block ? 'Editar Horário' : 'Adicionar Horário';
    $('availabilityWhen').textContent       = block ? whenText(block) : '';
    $('availabilityRepeat').hidden          = !!block;
    $('availabilityDelete').hidden          = !block;
    setRadio('availStatus', block?.status || 'free');
    setRadio('availRepeat', 'weekly');
    dayInputs.forEach(i => { i.checked = Number(i.value) === day; });
    $('availDate').value  = date;
    $('availStart').value = block?.start || preset.start || '08:00';
    $('availEnd').value   = block?.end   || preset.end   || '09:00';
    showError('');
    syncRepeat();
    modals.open('availabilityModal');
  }

  function readForm() {
    const base = { status: radio('availStatus'), start: $('availStart').value, end: $('availEnd').value };
    if (editing) return [{ ...editing, ...base }];
    if (radio('availRepeat') === 'once') return [{ ...base, weekday: null, date: $('availDate').value }];
    return dayInputs.filter(i => i.checked).map(i => ({ ...base, weekday: Number(i.value), date: null }));
  }

  function validate(list) {
    if (!list.length) return 'Escolha ao menos um dia da semana.';
    const { start, end, weekday, date } = list[0];
    if (weekday === null && !date) return 'Informe a data.';
    if (!start || !end) return 'Informe o início e o fim.';
    if (end <= start) return 'O fim precisa ser depois do início.';
    if (start < OPEN || end > CLOSE) return 'Use um horário entre 6:00 e 23:00.';
    for (const b of list) {
      const other = blocks.find(o => o.id !== b.id && o.weekday === b.weekday && o.date === b.date
        && o.start < b.end && o.end > b.start);
      if (other) return `Já existe um horário informado das ${other.start} às ${other.end} (${whenText(other).toLowerCase()}). Edite ou exclua esse horário antes.`;
    }
    return '';
  }

  async function run(btn, action, success) {
    if (btn.classList.contains('is-loading')) return;
    btn.classList.add('is-loading');
    try {
      await action();
      modals.close('availabilityModal');
      utils.showToast(success, 'success');
      await reload();
    } catch (err) {
      console.error(err);
      utils.showToast('Não foi possível concluir. Verifique a conexão e tente de novo.', 'error');
    } finally {
      btn.classList.remove('is-loading');
    }
  }

  $('availabilityForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const list  = readForm();
    const error = validate(list);
    showError(error);
    if (error) return;
    run($('availabilitySave'),
      () => (editing ? storage.updateAvailability(list[0]) : storage.addAvailability(list)),
      'Horário salvo.');
  });
  $('availabilityDelete').addEventListener('click', () =>
    run($('availabilityDelete'), () => storage.deleteAvailability(editing.id), 'Horário excluído.'));
  $('availabilityCancel').addEventListener('click', () => modals.close('availabilityModal'));
  $('availabilityRepeat').addEventListener('change', syncRepeat);
  $('addAvailabilityBtn').addEventListener('click', () => { if (fc) openForm(null); });

  /* ====== Início ====== */
  const loadFailed = (err) => {
    console.error(err);
    utils.showToast('Não foi possível carregar a disponibilidade. Recarregue a página.', 'error');
  };

  try {
    let teachers;
    [ctx, students, classes, teachers] = await Promise.all([
      storage.getContext(), storage.getStudents(), storage.getClasses(), storage.getTeachers(),
    ]);
    if (ctx.role === 'admin') {
      $('availabilityTeacher').innerHTML = [{ id: ctx.uid, name: 'Minha agenda' }, ...teachers]
        .map(t => `<option value="${t.id}">${utils.escapeHtml(t.name)}</option>`).join('');
      $('availabilityTeacher').addEventListener('change', e => loadTeacher(e.target.value).catch(loadFailed));
    }
    await loadTeacher(ctx.uid);
    initCalendar();
    fc.setOption('selectable', true);
  } catch (err) {
    loadFailed(err);
  }
});
