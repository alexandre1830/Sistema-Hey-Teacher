/* ==========================================================================
   REPASSES.JS — Cálculo do repasse dos professores
   Regras:
   - valor fixo por aula, o mesmo para turma e individual; a aula de turma conta uma vez;
   - recebe quem era o responsável quando a aula foi registrada (sem responsável = admin, sem repasse);
   - presença e falta não avisada são pagas; em turma, basta um aluno assim;
   - aula só com faltas justificadas não é paga: vira reposição em aberto e o
     pagamento entra quando (e no mês em que) a reposição é dada;
   - vale o valor em vigor na data da aula; mudança de valor não altera o passado;
   - o período é o mês, do primeiro ao último dia.
   ========================================================================== */

window.HT = window.HT || {};

HT.payouts = (() => {

  const { utils } = HT;

  const isPaid = lesson => lesson.records.some(r => r.status !== 'justified');

  /* Valor em vigor na data. Antes do primeiro valor cadastrado vale o próprio primeiro:
     as aulas dadas antes do cadastro também precisam de preço. Sem valor: null */
  function rateAt(rates, teacherId, date) {
    const own = rates
      .filter(r => r.teacherId === teacherId)
      .sort((a, b) => a.validFrom.localeCompare(b.validFrom));
    const current = own.filter(r => r.validFrom <= date).pop() || own[0];
    return current ? current.amount : null;
  }

  /* Aulas agendadas pelos horários das turmas e dos alunos, dentro do contrato.
     Só as que têm professor designado */
  function scheduledLessons(students, classes, from, to) {
    const active  = students.filter(s => (s.status || 'active') === 'active');
    const inForce = (s, date) =>
      (!s.contractStart || date >= s.contractStart) && (!s.contractEnd || date <= s.contractEnd);

    const sources = [
      ...classes.map(c => ({ ...c, isClass: true, students: active.filter(s => s.classId === c.id) })),
      ...active.filter(s => !s.classId).map(s => ({ ...s, students: [s] })),
    ].filter(src => src.teacherId);

    const lessons = [];
    const day = new Date(`${from}T12:00:00`);
    for (let date = from; date <= to; date = utils.toLocalDate(day)) {
      sources.forEach(src => {
        if (!src.students.some(s => inForce(s, date))) return;
        (src.schedules || [])
          .filter(x => x.time && utils.getDayNumber(x.day) === day.getDay())
          .sort((a, b) => a.time.localeCompare(b.time))
          .forEach(x => lessons.push({
            source: src.id, teacherId: src.teacherId, date, time: x.time, duration: x.duration || 60,
            classId:   src.isClass ? src.id : null,
            studentId: src.isClass ? null : src.id,
          }));
      });
      day.setDate(day.getDate() + 1);
    }
    return lessons;
  }

  /* Tira as agendadas que já têm registro (ex.: a aula de hoje já lançada).
     Reposição não ocupa horário: é uma aula a mais */
  function withoutRegistered(scheduled, lessons, students) {
    const classOf = new Map(students.map(s => [s.id, s.classId]));
    const taken   = new Map();
    lessons.filter(l => !l.records[0].makeupFor).forEach(l => {
      const sid = l.records[0].studentId;
      const key = `${l.classId || classOf.get(sid) || sid}|${l.date}`;
      taken.set(key, (taken.get(key) || 0) + 1);
    });
    return scheduled.filter(l => {
      const key  = `${l.source}|${l.date}`;
      const left = taken.get(key) || 0;
      if (left) taken.set(key, left - 1);
      return !left;
    });
  }

  /* Resumo do mês, um item por professor:
     done (aulas pagáveis já registradas), upcoming (agendadas de hoje até o fim do mês),
     projected (a soma), paid, due (dadas menos pagas) e makeups (reposições em aberto).
     done e upcoming trazem count, value e lessons (uma a uma, em ordem de data, com o value de cada) */
  function monthSummary(month, { teachers, students, classes, attendance, rates, payouts }) {
    const [y, m]  = month.split('-').map(Number);
    const first   = `${month}-01`;
    const last    = utils.toLocalDate(new Date(y, m, 0));
    const today   = utils.getCurrentDate();
    const from    = today > first ? today : first;

    const lessons  = utils.groupLessons(attendance);
    const inMonth  = lessons.filter(l => l.date.startsWith(month));
    const upcoming = from > last ? []
      : withoutRegistered(scheduledLessons(students, classes, from, last), inMonth, students);
    const done     = inMonth.filter(isPaid).map(l => ({
      teacherId: l.records[0].teacherId, date: l.date, records: l.records,
      classId: l.classId, studentId: l.classId ? null : l.records[0].studentId,
    }));
    const open     = utils.openMakeups(attendance).filter(l => l.date <= last);
    const paidNow  = payouts.filter(p => p.reference === month);

    /* Quem perdeu o acesso continua aparecendo nos meses em que deu aula ou recebeu */
    const names = new Map([...rates, ...payouts].map(r => [r.teacherId, r.teacherName]));
    const known = new Set(teachers.map(t => t.id));
    const gone  = [...new Set([...done, ...paidNow].map(x => x.teacherId))]
      .filter(id => id && !known.has(id))
      .map(id => ({ id, name: names.get(id) || 'Professor removido', removed: true }));

    const total = (list, id) => {
      const own = list.filter(l => l.teacherId === id)
        .map(l => ({ ...l, value: rateAt(rates, id, l.date) || 0 }))
        .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
      return { count: own.length, value: own.reduce((sum, l) => sum + l.value, 0), lessons: own };
    };

    return [...teachers, ...gone]
      .map(t => {
        const d        = total(done, t.id);
        const u        = total(upcoming, t.id);
        const payments = paidNow.filter(p => p.teacherId === t.id);
        const paid     = payments.reduce((sum, p) => sum + p.amount, 0);
        return {
          id: t.id, name: t.name, removed: !!t.removed,
          rate: rateAt(rates, t.id, month === today.slice(0, 7) ? today : last),
          done: d, upcoming: u, payments, paid,
          projected: d.value + u.value,
          due:       Math.max(d.value - paid, 0),
          makeups:   open.filter(l => l.records[0].teacherId === t.id).length,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  return { rateAt, monthSummary };
})();
