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
    /* ON DELETE CASCADE no banco remove frequências e pagamentos vinculados */
    const { error } = await db.from('students')
      .delete()
      .eq('id', id)
      .eq('user_id', sid);
    if (error) throw error;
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

  async function getAttendance() {
    const sid = await _schoolId();
    const { data, error } = await db.from('attendance')
      .select('*')
      .eq('user_id', sid)
      .order('date', { ascending: false });
    if (error) throw error;
    return data.map(_toAttendance);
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

  async function savePayment(data) {
    const sid = await _schoolId();
    const row = _fromPayment(data);

    if (data.id) {
      const { data: updated, error } = await db.from('payments')
        .update(row)
        .eq('id', data.id)
        .eq('user_id', sid)
        .select()
        .single();
      if (error) throw error;
      return _toPayment(updated);
    } else {
      const { data: inserted, error } = await db.from('payments')
        .insert({ ...row, user_id: sid })
        .select()
        .single();
      if (error) throw error;
      return _toPayment(inserted);
    }
  }

  async function deletePayment(id) {
    const sid = await _schoolId();
    const { error } = await db.from('payments')
      .delete().eq('id', id).eq('user_id', sid);
    if (error) throw error;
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
     STUBS de compatibilidade (localStorage não é mais usado)
     ==================================================================== */
  function seedData() { /* no-op — dados reais via Supabase */ }
  function clearAll()  { /* no-op */ }

  return {
    getStudents, getStudent, saveStudent, deleteStudent, fillMissingStartDates,
    getClasses,  getClass,  saveClass,  deleteClass,
    getAttendance, getStudentAttendance, saveAttendance, deleteAttendance,
    getPayments,   getStudentPayments,   savePayment,   deletePayment,
    getProfile, saveProfile,
    getContext, getTeachers, manageTeachers,
    getProgressCategories, saveProgressCategory, deleteProgressCategory,
    getProgressContents,   saveProgressContent,  deleteProgressContent,
    getStudentProgressRecords, getAllStudentProgress,
    saveStudentProgress, bulkSaveStudentProgress, deleteStudentProgress,
    seedData, clearAll,
  };

})();
