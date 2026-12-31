/* ==========================================================================
   ALUNO-EDICAO.JS — Edição rápida nas abas do perfil do aluno
   Frequência, pagamento e progresso do aluno aberto, sem sair da página de Alunos.
   Cada open... recebe onSaved, chamado depois de gravar ou excluir.
   ========================================================================== */

window.HT = window.HT || {};

HT.alunoEdicao = (() => {

  const { utils, storage, modals, anexo } = HT;
  const el      = id => document.getElementById(id);
  const checked = (form, name) => document.querySelector(`#${form} input[name="${name}"]:checked`)?.value || '';
  const check   = (form, name, value) => {
    document.querySelectorAll(`#${form} input[name="${name}"]`).forEach(r => { r.checked = r.value === (value || ''); });
  };

  let lesson   = null;   // { student, record, onSaved }
  let payment  = null;   // { student, record, onSaved }
  let payPdf   = null;   // campo do PDF anexado
  let progress = null;   // { student, content, records, onSaved }

  /* Grava com o botão travado (sem envio duplo), fecha a janela e atualiza a aba */
  async function submit(btnId, overlayId, message, action, onSaved) {
    const btn = el(btnId);
    if (btn.disabled) return;
    btn.disabled = true;
    btn.classList.add('is-loading');
    try {
      await action();
      modals.close(overlayId);
      utils.showToast(message, 'success');
      onSaved();
    } catch (err) {
      utils.showToast('Erro ao salvar. Tente novamente.', 'error');
      console.error(err);
    } finally {
      btn.disabled = false;
      btn.classList.remove('is-loading');
    }
  }

  /* ====== Confirmação de exclusão (a mesma janela para tudo na página) ====== */
  let pendingDelete = null;

  function askDelete(message, action) {
    pendingDelete = action;
    el('deleteConfirmDesc').textContent = message;
    modals.open('deleteConfirmOverlay');
  }

  async function runDelete() {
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
  }

  /* ====== Frequência ======
     Em aula de turma, data, conteúdo e observação são da turma inteira: aqui só muda
     a presença deste aluno. O resto é editado na página de Frequência */
  function openLesson({ student, record = null, className = '', onSaved }) {
    lesson = { student, record, onSaved };
    const isClass = !!record?.classId;
    el('lessonForm').reset();
    el('lessonDateError').textContent = '';
    el('lessonModalTitle').textContent    = record ? 'Editar Frequência' : 'Registrar Aula';
    el('lessonModalSubtitle').textContent = isClass ? `${student.name} · ${className}` : student.name;
    el('lessonDate').value    = record?.date || utils.getCurrentDate();
    el('lessonContent').value = record?.lessonContent || '';
    el('lessonNotes').value   = record?.notes || '';
    check('lessonForm', 'lessonStatus', record?.status || 'present');
    ['lessonDate', 'lessonContent', 'lessonNotes'].forEach(id => { el(id).disabled = isClass; });
    el('lessonClassHint').hidden = !isClass;
    el('lessonDelete').hidden    = !record || isClass;
    modals.open('lessonModalOverlay');
  }

  function saveLesson(e) {
    e.preventDefault();
    const { student, record, onSaved } = lesson;
    const date = el('lessonDate').value;
    el('lessonDateError').textContent = date ? '' : 'Informe a data.';
    if (!date) return;
    submit('lessonSave', 'lessonModalOverlay', record ? 'Frequência atualizada!' : 'Aula registrada!', () =>
      storage.saveAttendance({
        id: record?.id, studentId: student.id, classId: record?.classId || null, date,
        status:        checked('lessonForm', 'lessonStatus'),
        lessonContent: el('lessonContent').value.trim(),
        notes:         el('lessonNotes').value,
      }), onSaved);
  }

  function deleteLesson() {
    const { student, record, onSaved } = lesson;
    askDelete(`Excluir a aula de ${student.name} de ${utils.formatDate(record.date)}?`, async () => {
      await storage.deleteAttendance([record.id]);
      modals.close('lessonModalOverlay');
      utils.showToast('Registro excluído.', 'warning');
      onSaved();
    });
  }

  /* ====== Pagamento ====== */
  /* Primeiro mês ainda sem registro, a partir do atual (ou do início do aluno) */
  function nextOpenMonth(student, payments) {
    const start = (student.contractStart || '').slice(0, 7);
    const now   = utils.getCurrentMonth();
    let month   = start > now ? start : now;
    while (payments.some(p => p.reference === month)) month = utils.addMonths(month, 1);
    return month;
  }

  function syncPaidFields() {
    const paid = el('payStatus').value === 'paid';
    el('payPaidFields').hidden = !paid;
    if (paid && !el('payDate').value) el('payDate').value = utils.getCurrentDate();
  }

  function openPayment({ student, record = null, payments = [], onSaved }) {
    payment = { student, record, onSaved };
    const month = record?.reference || nextOpenMonth(student, payments);
    el('payForm').reset();
    ['payReferenceError', 'payAmountError'].forEach(id => { el(id).textContent = ''; });
    el('payModalTitle').textContent    = record ? 'Editar Pagamento' : 'Novo Pagamento';
    el('payModalSubtitle').textContent = student.name;
    el('payReference').value = month;
    el('payAmount').value    = record ? record.amount : student.monthlyFee || '';
    el('payDueDate').value   = record ? record.dueDate || '' : utils.dueDateFor(student, month);
    el('payStatus').value    = record && record.status !== 'paid' ? 'pending' : 'paid';
    el('payDate').value      = record?.paidDate || '';
    el('payNotes').value     = record?.notes || '';
    check('payForm', 'payMethod', record?.method);
    el('payDelete').hidden   = !record;
    payPdf.set(record);
    syncPaidFields();
    modals.open('payModalOverlay');
  }

  function savePayment(e) {
    e.preventDefault();
    const { student, record, onSaved } = payment;
    const reference = el('payReference').value;
    const amount    = el('payAmount').value;
    const paid      = el('payStatus').value === 'paid';
    el('payReferenceError').textContent = reference ? '' : 'Informe a referência.';
    el('payAmountError').textContent    = amount    ? '' : 'Informe o valor.';
    if (!reference || !amount) return;
    submit('paySave', 'payModalOverlay', record ? 'Pagamento atualizado!' : 'Pagamento registrado!', () =>
      storage.savePayment({
        id: record?.id, studentId: student.id, reference, amount: Number(amount),
        dueDate:  el('payDueDate').value || null,
        status:   paid ? 'paid' : 'pending',
        paidDate: paid ? el('payDate').value || utils.getCurrentDate() : null,
        method:   checked('payForm', 'payMethod'),
        notes:    el('payNotes').value,
        ...payPdf.value(),
      }), onSaved);
  }

  function deletePayment() {
    const { student, record, onSaved } = payment;
    askDelete(`Excluir o pagamento de ${student.name} referente a ${utils.formatMonthYear(record.reference)}?${record.filePath ? ' A nota fiscal anexada também será apagada.' : ''}`, async () => {
      await storage.deletePayment(record.id);
      modals.close('payModalOverlay');
      utils.showToast('Pagamento excluído.', 'warning');
      onSaved();
    });
  }

  /* ====== Progresso ====== */
  /* records: registros deste aluno neste conteúdo, do mais recente para o mais antigo */
  function openProgress({ student, content, records, onSaved }) {
    progress = { student, content, records, onSaved };
    const latest = records[0];
    el('progForm').reset();
    el('progDateError').textContent     = '';
    el('progModalSubtitle').textContent = student.name;
    el('progContentTitle').textContent  = content.title;
    el('progDate').value  = latest?.date  || utils.getCurrentDate();
    el('progNotes').value = latest?.notes || '';
    check('progForm', 'progStatus', latest?.status || 'realizado');
    el('progClear').hidden = !latest;
    modals.open('progModalOverlay');
  }

  function saveProgress(e) {
    e.preventDefault();
    const { student, content, records, onSaved } = progress;
    const date   = el('progDate').value;
    const latest = records[0];
    el('progDateError').textContent = date ? '' : 'Informe a data.';
    if (!date) return;
    submit('progSave', 'progModalOverlay', 'Progresso atualizado!', () =>
      storage.saveStudentProgress({
        /* Data nova entra no histórico; na mesma data ou antes, corrige o registro que vale hoje */
        id: latest && date <= latest.date ? latest.id : undefined,
        studentId: student.id, contentId: content.id, date,
        status: checked('progForm', 'progStatus'),
        notes:  el('progNotes').value.trim(),
      }), onSaved);
  }

  function clearProgress() {
    const { content, records, onSaved } = progress;
    askDelete(`Limpar o progresso de "${content.title}"? O conteúdo volta a ficar sem registro.`, async () => {
      await Promise.all(records.map(r => storage.deleteStudentProgress(r.id)));
      modals.close('progModalOverlay');
      utils.showToast('Progresso limpo.', 'warning');
      onSaved();
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    payPdf = anexo.create('payPdf');
    el('lessonForm').addEventListener('submit', saveLesson);
    el('lessonDelete').addEventListener('click', deleteLesson);
    el('payForm').addEventListener('submit', savePayment);
    el('payDelete').addEventListener('click', deletePayment);
    el('payStatus').addEventListener('change', syncPaidFields);
    el('payReference').addEventListener('change', e => {
      if (e.target.value && !payment.record) el('payDueDate').value = utils.dueDateFor(payment.student, e.target.value);
    });
    el('progForm').addEventListener('submit', saveProgress);
    el('progClear').addEventListener('click', clearProgress);
    el('deleteConfirm').addEventListener('click', runDelete);
    el('deleteCancel').addEventListener('click', () => { pendingDelete = null; modals.close('deleteConfirmOverlay'); });
    ['lesson', 'pay', 'prog'].forEach(name =>
      el(`${name}Cancel`).addEventListener('click', () => modals.close(`${name}ModalOverlay`)));
  });

  return { openLesson, openPayment, openProgress, askDelete };
})();
