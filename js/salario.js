/* ==========================================================================
   SALARIO.JS — Finanças do professor: só o próprio salário
   Usa o mesmo cálculo da tela de Saídas do admin (repasses.js), então os dois
   veem os mesmos valores. O mês e o gráfico são controlados por financas.js.
   ========================================================================== */

window.HT = window.HT || {};

HT.salario = (() => {

  const { utils, storage, payouts } = HT;
  const money  = utils.formatCurrency;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  let data = null;                           // dados do cálculo (null enquanto carrega)

  async function init() {
    try {
      data = await storage.getMySalary();
      renderHistory();
    } catch (err) {
      console.error(err);
      document.getElementById('salaryPayments').innerHTML = `
        <div class="empty-state">
          <i class="fa-solid fa-triangle-exclamation empty-state-icon"></i>
          <p class="empty-state-title">Não foi possível carregar o seu salário</p>
          <p class="empty-state-desc">Recarregue a página para tentar de novo.</p>
        </div>`;
    }
  }

  function render(month) {
    if (!data) return;
    const me = payouts.monthSummary(month, data).find(t => t.id === data.teachers[0].id);

    utils.setTextContent('salProjected',     money(me.projected));
    utils.setTextContent('salProjectedNote', plural(me.done.count + me.upcoming.count, 'aula', 'aulas') + ' no mês');
    utils.setTextContent('salLessons',       me.done.count);
    utils.setTextContent('salLessonsNote',   me.rate === null ? 'Valor por aula ainda não definido' : `${money(me.rate)} por aula`);
    utils.setTextContent('salPaid',          money(me.paid));
    const last = me.payments[me.payments.length - 1];
    utils.setTextContent('salPaidNote',      last ? `Pago em ${utils.formatDate(last.paidDate)}` : 'Nenhum pagamento neste mês');
  }

  /* Histórico completo, do mês mais recente para o mais antigo (não muda com o mês escolhido) */
  function renderHistory() {
    const list = [...data.payouts].sort((a, b) =>
      b.reference.localeCompare(a.reference) || b.paidDate.localeCompare(a.paidDate));

    document.getElementById('salaryPayments').innerHTML = list.length
      ? list.map(p => `
        <div class="payment-record">
          <span class="payment-record-ref">${utils.formatMonthYear(p.reference)}
            <small>Pago em ${utils.formatDate(p.paidDate)}${p.method ? ` · ${utils.escapeHtml(utils.formatMethod(p.method))}` : ''}</small>
          </span>
          <span class="payment-record-amount">${money(p.amount)}</span>
        </div>`).join('')
      : `
        <div class="empty-state empty-state--sm">
          <i class="fa-solid fa-hand-holding-dollar empty-state-icon"></i>
          <p>Nenhum pagamento registrado ainda</p>
        </div>`;
  }

  /* Salário recebido referente ao mês, para o gráfico */
  function receivedIn(month) {
    return (data?.payouts || []).filter(p => p.reference === month).reduce((sum, p) => sum + p.amount, 0);
  }

  return { init, render, receivedIn };
})();
