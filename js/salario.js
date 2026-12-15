/* ==========================================================================
   SALARIO.JS — Finanças do professor: só o próprio salário
   Usa o mesmo cálculo da tela de Saídas do admin (repasses.js), então os dois
   veem os mesmos valores. O mês é controlado por financas.js.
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
    utils.setTextContent('salPaidNote',      plural(me.payments.length, 'pagamento', 'pagamentos'));

    document.getElementById('salaryPayments').innerHTML = me.payments.length
      ? me.payments.map(p => `
        <div class="payment-record">
          <span class="payment-record-ref">${utils.formatDate(p.paidDate)}${p.method ? ` · ${utils.escapeHtml(utils.formatMethod(p.method))}` : ''}</span>
          <span class="payment-record-amount">${money(p.amount)}</span>
        </div>`).join('')
      : `
        <div class="empty-state empty-state--sm">
          <i class="fa-solid fa-hand-holding-dollar empty-state-icon"></i>
          <p>Nenhum pagamento registrado em ${utils.formatMonthYear(month)}</p>
        </div>`;
  }

  return { init, render };
})();
