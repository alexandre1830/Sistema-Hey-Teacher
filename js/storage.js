/* ==========================================================================
   STORAGE.JS — Camada de dados (Supabase)
   Todas as funções são assíncronas e retornam Promises.
   ========================================================================== */

window.HT = window.HT || {};

HT.storage = (() => {

  const db = HT.supabase;

  /* ====== Contexto do usuário: papel (admin/teacher) e escola dona dos dados ======
     Todos os registros pertencem à escola (user_id = ID do admin). Para o admin,
     escola = ele mesmo; para o professor, a escola que o convidou. Cacheado por página. */
  let _ctxPromise = null;

  function getContext() {
    if (!_ctxPromise) {
      _ctxPromise = (async () => {
        const { data: { user } } = await db.auth.getUser();
        if (!user) throw new Error('Usuário não autenticado.');
        const { data } = await db.from('profiles')
          .select('role, school_id').eq('id', user.id).single();
        return { uid: user.id, role: data?.role || null, schoolId: data?.school_id || null };
      })().catch(err => { _ctxPromise = null; throw err; });
    }
    return _ctxPromise;
  }

  async function _schoolId() {
    const { schoolId } = await getContext();
    if (!schoolId) throw new Error('Conta sem acesso a uma escola.');
    return schoolId;
  }

  async function _isTeacher() {
    return (await getContext()).role === 'teacher';
  }

  /* ====================================================================
     MAPPERS — converte snake_case (DB) ↔ camelCase (JS)
     ==================================================================== */

  /* --- Alunos --- */
  function _toStudent(r) {
    return {
      id:         r.id,
      name:       r.name,
      age:        r.age,
      email:      r.email       || '',
      phone:      r.phone       || '',
      origin:     r.origin      || '',
      occupation: r.occupation  || '',
      status:     r.status      || 'active',
      classId:    r.class_id    || null,
      teacherId:  r.teacher_id  || null,
      level:      r.level       || '',
      schedules:  r.schedules   || [],
      monthlyFee:    r.monthly_fee,
      payDay:        r.pay_day,
      contractStart: r.contract_start || null,
      contractEnd:   r.contract_end   || null,
      notes:         r.notes          || '',
      createdAt:     r.created_at,
    };
  }
  function _fromStudent(d) {
    return {
      name:           d.name,
      age:            d.age           || null,
      email:          d.email         || null,
      phone:          d.phone         || null,
      origin:         d.origin        || null,
      occupation:     d.occupation    || null,
      status:         d.status        || 'active',
      class_id:       d.classId       || null,
      /* Aluno de turma segue o professor da turma; o campo só vale para aula individual */
      teacher_id:     d.classId ? null : (d.teacherId || null),
      level:          d.level         || null,
      schedules:      d.schedules     || [],
      monthly_fee:    d.monthlyFee    ? +d.monthlyFee : null,
      pay_day:        d.payDay        ? +d.payDay      : null,
      contract_start: d.contractStart || null,
      contract_end:   d.contractEnd   || null,
      notes:          d.notes         || '',
    };
  }

  /* --- Turmas --- */
  function _toClass(r) {
    return {
      id:         r.id,
      name:       r.name,
      level:      r.level     || '',
      schedules:  r.schedules || [],
      studentIds: (r.students || []).map(s => s.id),
      teacherId:  r.teacher_id || null,
      notes:      r.notes     || '',
      createdAt:  r.created_at,
    };
  }
  function _fromClass(d) {
    return {
      name:       d.name,
      level:      d.level     || null,
      schedules:  d.schedules || [],
      teacher_id: d.teacherId || null,
      notes:      d.notes     || '',
    };
  }

  /* --- Frequência --- */
  function _toAttendance(r) {
    return {
      id:            r.id,
      studentId:     r.student_id,
      classId:       r.class_id     || null,
      date:          r.date,
      status:        r.status,
      lessonContent: r.lesson_content || '',
      notes:         r.notes          || '',
      createdBy:     r.created_by     || null,
      teacherId:     r.teacher_id     || null,   // responsável no dia (preenchido pelo banco)
      makeupFor:     r.makeup_for     || null,   // falta justificada que esta aula repõe
      createdAt:     r.created_at,
    };
  }
  function _fromAttendance(d) {
    return {
      student_id:      d.studentId,
      class_id:        d.classId       || null,
      date:            d.date,
      status:          d.status,
      lesson_content:  d.lessonContent || '',
      notes:           d.notes         || '',
      /* Só vai no registro da reposição; ao editar, a ligação fica como está */
      ...(d.makeupFor ? { makeup_for: d.makeupFor } : {}),
    };
  }

  /* --- Pagamentos --- */
  function _toPayment(r) {
    return {
      id:        r.id,
      studentId: r.student_id,
      reference: r.reference,
      amount:    r.amount,
      dueDate:   r.due_date  || null,
      status:    r.status,
      paidDate:  r.paid_date || null,
      method:    r.method    || null,
      notes:     r.notes     || '',
      filePath:  r.file_path || null,
      fileName:  r.file_name || '',
      fileSize:  r.file_size || 0,
      createdAt: r.created_at,
    };
  }
  function _fromPayment(d) {
    return {
      student_id: d.studentId,
      reference:  d.reference,
      amount:     +d.amount,
      due_date:   d.dueDate   || null,
      status:     d.status,
      paid_date:  d.paidDate  || null,
      method:     d.method    || null,
      notes:      d.notes     || '',
    };
  }

  /* --- Valor por aula e repasses dos professores --- */
  function _toTeacherRate(r) {
    return {
      id:          r.id,
      teacherId:   r.teacher_id,
      teacherName: r.teacher_name || '',
      amount:      Number(r.amount),
      validFrom:   r.valid_from,
    };
  }
  function _toTeacherPayout(r) {
    return {
      id:          r.id,
      teacherId:   r.teacher_id,
      teacherName: r.teacher_name || '',
      reference:   r.reference,
      amount:      Number(r.amount),
      paidDate:    r.paid_date,
      method:      r.method || null,
      notes:       r.notes  || '',
    };
  }

  /* ====================================================================
     ALUNOS
     ==================================================================== */

  async function getStudents() {
    /* Professor não lê a tabela direto: a função devolve só os alunos dele, sem dados financeiros */
    if (await _isTeacher()) {
      const { data, error } = await db.rpc('teacher_students');
      if (error) throw error;
      return data.map(_toStudent);
    }
    const sid = await _schoolId();
    const { data, error } = await db.from('students')
      .select('*')
      .eq('user_id', sid)
      .order('name');
    if (error) throw error;
    return data.map(_toStudent);
  }

  async function getStudent(id) {
    if (await _isTeacher()) return (await getStudents()).find(s => s.id === id) || null;
    const sid = await _schoolId();
    const { data, error } = await db.from('students')
      .select('*')
      .eq('id', id)
      .eq('user_id', sid)
      .single();
    if (error) return null;
    return _toStudent(data);
  }

  async function saveStudent(data) {
    const sid = await _schoolId();
    const row = _fromStudent(data);

    if (data.id) {
      const { data: updated, error } = await db.from('students')
        .update(row)
        .eq('id', data.id)
        .eq('user_id', sid)
        .select()
        .single();
      if (error) throw error;
      return _toStudent(updated);
    } else {
      const { data: inserted, error } = await db.from('students')
        .insert({ ...row, user_id: sid })
        .select()
        .single();
      if (error) throw error;
      return _toStudent(inserted);
    }
  }

  /* Aluno com pagamentos e sem data de início: assume a data da primeira aula registrada.
     Grava no banco e atualiza os objetos recebidos. */
  async function fillMissingStartDates(students, payments) {
    if (await _isTeacher()) return;
    const sid     = await _schoolId();
    const paying  = new Set(payments.map(p => p.studentId));
    const missing = students.filter(s => !s.contractStart && paying.has(s.id));

    await Promise.all(missing.map(async s => {
      try {
        const lessons = await getStudentAttendance(s.id);   // da mais recente para a mais antiga
        if (!lessons.length) return;
        s.contractStart = lessons[lessons.length - 1].date;
        const { error } = await db.from('students')
          .update({ contract_start: s.contractStart })
          .eq('id', s.id).eq('user_id', sid).is('contract_start', null);
        if (error) throw error;
      } catch (err) {
        console.error('Data de início não preenchida:', err);
      }
    }));
  }

  async function deleteStudent(id) {
    const sid = await _schoolId();
    const paths = (await getStudentPayments(id)).map(p => p.filePath);
    /* ON DELETE CASCADE no banco remove frequências e pagamentos vinculados */
    const { error } = await db.from('students')
      .delete()
      .eq('id', id)
      .eq('user_id', sid);
    if (error) throw error;
    await _removeFiles('payments', paths);
  }

  /* ====================================================================
     TURMAS
     ==================================================================== */

  async function getClasses() {
    const sid = await _schoolId();

    /* Professor: só as turmas dele; os alunos de cada turma vêm da lista dele
       (o JOIN com students voltaria vazio, pois ele não lê a tabela direto) */
    if (await _isTeacher()) {
      const [{ data, error }, students] = await Promise.all([
        db.from('classes').select('*').eq('user_id', sid).order('name'),
        getStudents(),
      ]);
      if (error) throw error;
      return data.map(r => ({
        ..._toClass(r),
        studentIds: students.filter(s => s.classId === r.id).map(s => s.id),
      }));
    }

    /* JOIN: inclui IDs dos alunos de cada turma via students.class_id */
    const { data, error } = await db.from('classes')
      .select('*, students(id)')
      .eq('user_id', sid)
      .order('name');
    if (error) throw error;
    return data.map(_toClass);
  }

  async function getClass(id) {
    const sid = await _schoolId();
    const { data, error } = await db.from('classes')
      .select('*, students(id)')
      .eq('id', id)
      .eq('user_id', sid)
      .single();
    if (error) return null;
    return _toClass(data);
  }

  async function saveClass(data) {
    const sid = await _schoolId();
    const row = _fromClass(data);

    let classId = data.id;

    if (data.id) {
      const { error } = await db.from('classes')
        .update(row)
        .eq('id', data.id)
        .eq('user_id', sid);
      if (error) throw error;
    } else {
      const { data: inserted, error } = await db.from('classes')
        .insert({ ...row, user_id: sid })
        .select()
        .single();
      if (error) throw error;
      classId = inserted.id;
    }

    /* Sincronizar studentIds: atualizar students.class_id */
    if (Array.isArray(data.studentIds)) {
      const newIds = data.studentIds;

      /* Alunos atualmente na turma */
      const { data: current } = await db.from('students')
        .select('id')
        .eq('class_id', classId)
        .eq('user_id', sid);
      const currentIds = (current || []).map(s => s.id);

      const toRemove = currentIds.filter(i => !newIds.includes(i));
      const toAdd    = newIds.filter(i => !currentIds.includes(i));

      if (toRemove.length > 0) {
        await db.from('students').update({ class_id: null })
          .in('id', toRemove).eq('user_id', sid);
      }
      if (toAdd.length > 0) {
        await db.from('students').update({ class_id: classId })
          .in('id', toAdd).eq('user_id', sid);
      }
    }

    return getClass(classId);
  }

  async function deleteClass(id) {
    const sid = await _schoolId();
    /* Desvincula alunos antes de deletar */
    await db.from('students').update({ class_id: null })
      .eq('class_id', id).eq('user_id', sid);
    const { error } = await db.from('classes')
      .delete().eq('id', id).eq('user_id', sid);
    if (error) throw error;
  }

  /* ====================================================================
     FREQUÊNCIA
     ==================================================================== */

  /* O banco devolve no máximo 1000 linhas por consulta: busca em páginas para o
     histórico (e o repasse dos professores) nunca ficar cortado */
  async function getAttendance() {
    const sid  = await _schoolId();
    const PAGE = 1000;
    const rows = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await db.from('attendance')
        .select('*')
        .eq('user_id', sid)
        .order('date', { ascending: false })
        .order('id')
        .range(from, from + PAGE - 1);
      if (error) throw error;
      rows.push(...data);
      if (data.length < PAGE) return rows.map(_toAttendance);
    }
  }

  async function getStudentAttendance(studentId) {
    const sid = await _schoolId();
    const { data, error } = await db.from('attendance')
      .select('*')
      .eq('student_id', studentId)
      .eq('user_id', sid)
      .order('date', { ascending: false });
    if (error) throw error;
    return data.map(_toAttendance);
  }

  async function saveAttendance(data) {
    const sid = await _schoolId();
    const row = _fromAttendance(data);

    if (data.id) {
      const { data: updated, error } = await db.from('attendance')
        .update(row)
        .eq('id', data.id)
        .eq('user_id', sid)
        .select()
        .single();
      if (error) throw error;
      return _toAttendance(updated);
    } else {
      const { data: inserted, error } = await db.from('attendance')
        .insert({ ...row, user_id: sid })
        .select()
        .single();
      if (error) throw error;
      return _toAttendance(inserted);
    }
  }

  /* ids: registros de uma aula (todos apagados numa única operação) */
  async function deleteAttendance(ids) {
    const sid = await _schoolId();
    const { error } = await db.from('attendance')
      .delete().in('id', ids).eq('user_id', sid);
    if (error) throw error;
  }

  /* ====================================================================
     PAGAMENTOS
     ==================================================================== */

  async function getPayments() {
    const sid = await _schoolId();
    const { data, error } = await db.from('payments')
      .select('*')
      .eq('user_id', sid)
      .order('reference', { ascending: false });
    if (error) throw error;
    return data.map(_toPayment);
  }

  async function getStudentPayments(studentId) {
    const sid = await _schoolId();
    const { data, error } = await db.from('payments')
      .select('*')
      .eq('student_id', studentId)
      .eq('user_id', sid)
      .order('reference', { ascending: false });
    if (error) throw error;
    return data.map(_toPayment);
  }

  /* data traz também os campos do PDF (ver HT.anexo) */
  async function savePayment(data) {
    const sid = await _schoolId();
    return _saveWithPdf('payments', data, data.previousPath, async pdf => {
      const row = { ..._fromPayment(data), ...pdf };
      const { data: saved, error } = data.id
        ? await db.from('payments').update(row).eq('id', data.id).eq('user_id', sid).select().single()
        : await db.from('payments').insert({ ...row, user_id: sid }).select().single();
      if (error) throw error;
      return _toPayment(saved);
    });
  }

  async function deletePayment(id) {
    const sid = await _schoolId();
    const { data, error } = await db.from('payments')
      .delete().eq('id', id).eq('user_id', sid).select();
    if (error) throw error;
    await _removeFiles('payments', data.map(p => p.file_path));
  }

  /* Endereço temporário (10 minutos) para abrir o PDF */
  async function getPaymentFileUrl(payment) {
    const { data, error } = await db.storage.from('payments').createSignedUrl(payment.filePath, 600);
    if (error) throw error;
    return data.signedUrl;
  }

  /* ====================================================================
     PDFs — buckets privados "materials" e "payments", uma pasta por escola
     ==================================================================== */

  /* Um PDF que sobra não atrapalha o uso: a falha aqui só vai para o console */
  async function _removeFiles(bucket, paths) {
    const list = paths.filter(Boolean);
    if (!list.length) return;
    const { error } = await db.storage.from(bucket).remove(list);
    if (error) console.error('PDF não removido do armazenamento:', error);
  }

  /* d.file é um PDF novo; sem ele, d.filePath mantém o atual (null remove).
     write(colunas do PDF) grava o registro. O PDF antigo (previousPath) só é
     apagado depois que o registro foi salvo; se a gravação falha, sai o novo. */
  async function _saveWithPdf(bucket, d, previousPath, write) {
    const pdf = {
      file_path: d.filePath || null,
      file_name: d.filePath ? d.fileName : null,
      file_size: d.filePath ? d.fileSize : null,
    };
    if (d.file) {
      const path = `${await _schoolId()}/${crypto.randomUUID()}.pdf`;
      const { error } = await db.storage.from(bucket).upload(path, d.file, { contentType: 'application/pdf' });
      if (error) throw error;
      Object.assign(pdf, { file_path: path, file_name: d.file.name, file_size: d.file.size });
    }
    let saved;
    try {
      saved = await write(pdf);
    } catch (err) {
      if (d.file) await _removeFiles(bucket, [pdf.file_path]);
      throw err;
    }
    if (previousPath !== pdf.file_path) await _removeFiles(bucket, [previousPath]);
    return saved;
  }

  /* ====================================================================
     PERFIL
     ==================================================================== */

  /* ====================================================================
     PROFESSORES (admin)
     ==================================================================== */

  /* Nomes dos professores da escola, para os seletores de turma/aluno */
  async function getTeachers() {
    if (await _isTeacher()) return [];
    const { data, error } = await db.from('profiles')
      .select('id, name, email').eq('role', 'teacher').order('name');
    if (error) throw error;
    return data.map(t => ({ id: t.id, name: t.name || t.email || 'Professor', email: t.email || '' }));
  }

  /* ---------- Ficha do professor (só o admin) ----------
     Nome e telefone ficam no perfil, que o próprio professor também edita;
     o resto fica em teacher_details, que ele não vê */
  async function getTeacherDetails() {
    const sid = await _schoolId();
    const [profiles, details] = await Promise.all([
      db.from('profiles').select('id, phone').eq('role', 'teacher'),
      db.from('teacher_details').select('*').eq('user_id', sid),
    ]);
    if (profiles.error || details.error) throw profiles.error || details.error;
    const byId = new Map(details.data.map(d => [d.teacher_id, d]));
    return new Map(profiles.data.map(p => {
      const d = byId.get(p.id) || {};
      return [p.id, {
        phone:     p.phone      || '',
        birthDate: d.birth_date || '',
        email:     d.email      || '',   // contato; vazio = o mesmo do login
        address:   d.address    || '',
        pixKey:    d.pix_key    || '',
        notes:     d.notes      || '',
      }];
    }));
  }

  async function saveTeacherDetails(teacherId, d) {
    const sid = await _schoolId();
    /* select: sem permissão o banco não acusa erro, só não altera nenhuma linha */
    const { data, error } = await db.from('profiles')
      .update({ name: d.name, phone: d.phone || null }).eq('id', teacherId).select('id');
    if (error) throw error;
    if (!data.length) throw new Error('Professor não encontrado.');

    const { error: detailsError } = await db.from('teacher_details').upsert({
      teacher_id: teacherId,
      user_id:    sid,
      birth_date: d.birthDate || null,
      email:      d.email     || null,
      address:    d.address   || null,
      pix_key:    d.pixKey    || null,
      notes:      d.notes     || null,
      updated_at: new Date().toISOString(),
    });
    if (detailsError) throw detailsError;
  }

  /* ---------- Valor por aula (cada mudança é uma linha, com a data em que passa a valer) ---------- */
  async function getTeacherRates() {
    const sid = await _schoolId();
    const { data, error } = await db.from('teacher_rates')
      .select('*').eq('user_id', sid).order('valid_from');
    if (error) throw error;
    return data.map(_toTeacherRate);
  }

  async function saveTeacherRate({ teacherId, teacherName, amount, validFrom }) {
    const sid = await _schoolId();
    const { error } = await db.from('teacher_rates').upsert({
      user_id: sid, teacher_id: teacherId, teacher_name: teacherName, amount, valid_from: validFrom,
    }, { onConflict: 'user_id,teacher_id,valid_from' });
    if (error) throw error;
  }

  async function deleteTeacherRate(id) {
    const sid = await _schoolId();
    const { error } = await db.from('teacher_rates').delete().eq('id', id).eq('user_id', sid);
    if (error) throw error;
  }

  /* ---------- Repasses pagos ---------- */
  async function getTeacherPayouts() {
    const sid = await _schoolId();
    const { data, error } = await db.from('teacher_payouts')
      .select('*').eq('user_id', sid).order('paid_date');
    if (error) throw error;
    return data.map(_toTeacherPayout);
  }

  async function saveTeacherPayout(d) {
    const sid = await _schoolId();
    const row = {
      teacher_id: d.teacherId, teacher_name: d.teacherName, reference: d.reference,
      amount: d.amount, paid_date: d.paidDate, method: d.method || null, notes: d.notes || null,
    };
    const { error } = d.id
      ? await db.from('teacher_payouts').update(row).eq('id', d.id).eq('user_id', sid)
      : await db.from('teacher_payouts').insert({ ...row, user_id: sid });
    if (error) throw error;
  }

  async function deleteTeacherPayout(id) {
    const sid = await _schoolId();
    const { error } = await db.from('teacher_payouts').delete().eq('id', id).eq('user_id', sid);
    if (error) throw error;
  }

  /* ---------- Salário do próprio professor ----------
     Ele não lê valores nem repasses direto: a função do banco devolve só os dele,
     no formato que o cálculo (repasses.js) espera */
  async function getMySalary() {
    const { data, error } = await db.rpc('my_salary');
    if (error) throw error;
    if (!data) throw new Error('Conta sem salário a mostrar.');
    return {
      teachers:   [{ id: data.teacher_id, name: '' }],
      students:   data.students.map(_toStudent),
      classes:    data.classes.map(_toClass),
      attendance: data.attendance.map(_toAttendance),
      rates:      data.rates.map(_toTeacherRate),
      payouts:    data.payouts.map(_toTeacherPayout),
    };
  }

  /* ---------- Disponibilidade ----------
     Cada um altera só os próprios horários; o admin também lê os dos professores */
  async function getAvailability(teacherId) {
    const sid = await _schoolId();
    const { data, error } = await db.from('teacher_availability')
      .select('*').eq('user_id', sid).eq('teacher_id', teacherId).order('start_time');
    if (error) throw error;
    return data.map(r => ({
      id:      r.id,
      status:  r.status,              // 'free' | 'busy'
      weekday: r.weekday ?? null,     // toda semana (0 = domingo)...
      date:    r.date    || null,     // ...ou só neste dia
      start:   r.start_time.slice(0, 5),
      end:     r.end_time.slice(0, 5),
    }));
  }

  async function addAvailability(blocks) {
    const { uid } = await getContext();
    const sid = await _schoolId();
    const { error } = await db.from('teacher_availability').insert(blocks.map(b => ({
      user_id: sid, teacher_id: uid, status: b.status, weekday: b.weekday, date: b.date,
      start_time: b.start, end_time: b.end,
    })));
    if (error) throw error;
  }

  async function updateAvailability({ id, status, start, end }) {
    const { uid } = await getContext();
    const { error } = await db.from('teacher_availability')
      .update({ status, start_time: start, end_time: end }).eq('id', id).eq('teacher_id', uid);
    if (error) throw error;
  }

  async function deleteAvailability(id) {
    const { uid } = await getContext();
    const { error } = await db.from('teacher_availability').delete().eq('id', id).eq('teacher_id', uid);
    if (error) throw error;
  }

  /* Convite, listagem com status e remoção rodam no servidor (Edge Function),
     pois exigem a chave de serviço do Supabase */
  async function manageTeachers(action, payload = {}) {
    const { data, error } = await db.functions.invoke('manage-teachers', { body: { action, ...payload } });
    if (error) {
      /* A função devolve { error } com a mensagem amigável; o SDK embrulha em FunctionsHttpError */
      let msg = error.message;
      try { msg = (await error.context.json()).error || msg; } catch { /* corpo não-JSON */ }
      throw new Error(msg);
    }
    return data;
  }

  async function getProfile() {
    const { data: { user } } = await db.auth.getUser();
    if (!user) return null;

    const { data } = await db.from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    return {
      name:    data?.name    || '',
      email:   data?.email   || user.email || '',
      phone:   data?.phone   || '',
      subject: data?.subject || '',
      bio:     data?.bio     || '',
      photo:   data?.photo   || null,
    };
  }

  async function saveProfile(profileData) {
    const { data: { user } } = await db.auth.getUser();
    if (!user) throw new Error('Não autenticado.');

    const { error } = await db.from('profiles').upsert({
      id:      user.id,
      name:    profileData.name    || null,
      email:   profileData.email   || null,
      phone:   profileData.phone   || null,
      subject: profileData.subject || null,
      bio:     profileData.bio     || null,
      photo:   profileData.photo   !== undefined ? profileData.photo : null,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    return getProfile();
  }

  /* ====================================================================
     PROGRESSO — Categorias
     ==================================================================== */

  function _toProgressCategory(r) {
    return { id: r.id, name: r.name, position: r.position ?? 0, createdAt: r.created_at };
  }

  async function getProgressCategories() {
    const sid = await _schoolId();
    const { data, error } = await db.from('progress_categories')
      .select('*').eq('user_id', sid).order('position');
    if (error) throw error;
    return data.map(_toProgressCategory);
  }

  async function saveProgressCategory(d) {
    const sid = await _schoolId();
    const row = { name: d.name, position: d.position ?? 0 };
    if (d.id) {
      const { data: u, error } = await db.from('progress_categories')
        .update(row).eq('id', d.id).eq('user_id', sid).select().single();
      if (error) throw error;
      return _toProgressCategory(u);
    }
    const { data: ins, error } = await db.from('progress_categories')
      .insert({ ...row, user_id: sid }).select().single();
    if (error) throw error;
    return _toProgressCategory(ins);
  }

  async function deleteProgressCategory(id) {
    const sid = await _schoolId();
    const { error } = await db.from('progress_categories')
      .delete().eq('id', id).eq('user_id', sid);
    if (error) throw error;
  }

  /* ====================================================================
     PROGRESSO — Conteúdos
     ==================================================================== */

  function _toProgressContent(r) {
    return {
      id: r.id, categoryId: r.category_id,
      title: r.title, description: r.description || '',
      position: r.position ?? 0, createdAt: r.created_at,
    };
  }

  async function getProgressContents() {
    const sid = await _schoolId();
    const { data, error } = await db.from('progress_contents')
      .select('*').eq('user_id', sid).order('position');
    if (error) throw error;
    return data.map(_toProgressContent);
  }

  async function saveProgressContent(d) {
    const sid = await _schoolId();
    const row = {
      category_id: d.categoryId, title: d.title,
      description: d.description || null, position: d.position ?? 0,
    };
    if (d.id) {
      const { data: u, error } = await db.from('progress_contents')
        .update(row).eq('id', d.id).eq('user_id', sid).select().single();
      if (error) throw error;
      return _toProgressContent(u);
    }
    const { data: ins, error } = await db.from('progress_contents')
      .insert({ ...row, user_id: sid }).select().single();
    if (error) throw error;
    return _toProgressContent(ins);
  }

  async function deleteProgressContent(id) {
    const sid = await _schoolId();
    const { error } = await db.from('progress_contents')
      .delete().eq('id', id).eq('user_id', sid);
    if (error) throw error;
  }

  /* ====================================================================
     PROGRESSO — Registros por aluno
     ==================================================================== */

  function _toStudentProgress(r) {
    return {
      id: r.id, studentId: r.student_id, contentId: r.content_id,
      status: r.status, date: r.date, notes: r.notes || '', createdAt: r.created_at,
    };
  }

  async function getStudentProgressRecords(studentId) {
    const sid = await _schoolId();
    const { data, error } = await db.from('student_progress')
      .select('*').eq('student_id', studentId).eq('user_id', sid)
      .order('date', { ascending: false });
    if (error) throw error;
    return data.map(_toStudentProgress);
  }

  async function getAllStudentProgress() {
    const sid = await _schoolId();
    const { data, error } = await db.from('student_progress')
      .select('*').eq('user_id', sid).order('date', { ascending: false });
    if (error) throw error;
    return data.map(_toStudentProgress);
  }

  async function saveStudentProgress(d) {
    const sid = await _schoolId();
    const row = {
      student_id: d.studentId, content_id: d.contentId,
      status: d.status, date: d.date, notes: d.notes || null,
    };
    if (d.id) {
      const { data: u, error } = await db.from('student_progress')
        .update(row).eq('id', d.id).eq('user_id', sid).select().single();
      if (error) throw error;
      return _toStudentProgress(u);
    }
    const { data: ins, error } = await db.from('student_progress')
      .insert({ ...row, user_id: sid }).select().single();
    if (error) throw error;
    return _toStudentProgress(ins);
  }

  async function bulkSaveStudentProgress(records) {
    const sid = await _schoolId();
    if (!records.length) return;
    const rows = records.map(d => ({
      user_id: sid, student_id: d.studentId, content_id: d.contentId,
      status: d.status, date: d.date, notes: d.notes || null,
    }));
    const { error } = await db.from('student_progress').insert(rows);
    if (error) throw error;
  }

  async function deleteStudentProgress(id) {
    const sid = await _schoolId();
    const { error } = await db.from('student_progress')
      .delete().eq('id', id).eq('user_id', sid);
    if (error) throw error;
  }

  /* ====================================================================
     MATERIAIS — pastas, materiais e PDFs (bucket privado "materials").
     O admin gerencia; o professor só lê (garantido pelas políticas do banco).
     ==================================================================== */

  const _files = () => db.storage.from('materials');

  function _toMaterialFolder(r) {
    return { id: r.id, parentId: r.parent_id || null, name: r.name, createdAt: r.created_at };
  }

  function _toMaterial(r) {
    return {
      id: r.id, folderId: r.folder_id || null, title: r.title,
      description: r.description || '', link: r.link || '',
      filePath: r.file_path || null, fileName: r.file_name || '', fileSize: r.file_size || 0,
      createdAt: r.created_at,
    };
  }

  async function getMaterialFolders() {
    const sid = await _schoolId();
    const { data, error } = await db.from('material_folders')
      .select('*').eq('user_id', sid).order('name');
    if (error) throw error;
    return data.map(_toMaterialFolder);
  }

  async function saveMaterialFolder(d) {
    const sid = await _schoolId();
    const row = { name: d.name, parent_id: d.parentId || null };
    const { data, error } = d.id
      ? await db.from('material_folders').update(row).eq('id', d.id).eq('user_id', sid).select().single()
      : await db.from('material_folders').insert({ ...row, user_id: sid }).select().single();
    if (error) throw error;
    return _toMaterialFolder(data);
  }

  /* Excluir a pasta não apaga nada de dentro: o conteúdo sobe para a pasta de cima */
  async function deleteMaterialFolder(folder) {
    const sid   = await _schoolId();
    const steps = [
      () => db.from('materials').update({ folder_id: folder.parentId }).eq('folder_id', folder.id).eq('user_id', sid),
      () => db.from('material_folders').update({ parent_id: folder.parentId }).eq('parent_id', folder.id).eq('user_id', sid),
      () => db.from('material_folders').delete().eq('id', folder.id).eq('user_id', sid),
    ];
    for (const step of steps) {
      const { error } = await step();
      if (error) throw error;
    }
  }

  async function getMaterials() {
    const sid = await _schoolId();
    const { data, error } = await db.from('materials')
      .select('*').eq('user_id', sid).order('title');
    if (error) throw error;
    return data.map(_toMaterial);
  }

  /* previousPath: PDF que o material tinha antes de editar */
  async function saveMaterial(d, previousPath = null) {
    const sid = await _schoolId();
    return _saveWithPdf('materials', d, previousPath, async pdf => {
      const row = {
        folder_id: d.folderId || null, title: d.title,
        description: d.description || null, link: d.link || null, ...pdf,
      };
      const { data, error } = d.id
        ? await db.from('materials').update(row).eq('id', d.id).eq('user_id', sid).select().single()
        : await db.from('materials').insert({ ...row, user_id: sid }).select().single();
      if (error) throw error;
      return _toMaterial(data);
    });
  }

  async function deleteMaterial(material) {
    const sid = await _schoolId();
    const { error } = await db.from('materials')
      .delete().eq('id', material.id).eq('user_id', sid);
    if (error) throw error;
    await _removeFiles('materials', [material.filePath]);
  }

  /* Endereços temporários (1 hora) para ver e para baixar o PDF */
  async function getMaterialFileUrls(material) {
    const [view, download] = await Promise.all([
      _files().createSignedUrl(material.filePath, 3600),
      _files().createSignedUrl(material.filePath, 3600, { download: material.fileName || true }),
    ]);
    if (view.error || download.error) throw view.error || download.error;
    return { view: view.data.signedUrl, download: download.data.signedUrl };
  }

  /* ====================================================================
     STUBS de compatibilidade (localStorage não é mais usado)
     ==================================================================== */
  function seedData() { /* no-op — dados reais via Supabase */ }
  function clearAll()  { /* no-op */ }

  return {
    getStudents, getStudent, saveStudent, deleteStudent, fillMissingStartDates,
    getClasses,  getClass,  saveClass,  deleteClass,
    getAttendance, getStudentAttendance, saveAttendance, deleteAttendance,
    getPayments,   getStudentPayments,   savePayment,   deletePayment, getPaymentFileUrl,
    getProfile, saveProfile,
    getContext, getTeachers, manageTeachers,
    getTeacherDetails, saveTeacherDetails,
    getTeacherRates,   saveTeacherRate,   deleteTeacherRate,
    getTeacherPayouts, saveTeacherPayout, deleteTeacherPayout, getMySalary,
    getAvailability, addAvailability, updateAvailability, deleteAvailability,
    getProgressCategories, saveProgressCategory, deleteProgressCategory,
    getProgressContents,   saveProgressContent,  deleteProgressContent,
    getStudentProgressRecords, getAllStudentProgress,
    saveStudentProgress, bulkSaveStudentProgress, deleteStudentProgress,
    getMaterialFolders, saveMaterialFolder, deleteMaterialFolder,
    getMaterials, saveMaterial, deleteMaterial, getMaterialFileUrls,
    seedData, clearAll,
  };

})();
