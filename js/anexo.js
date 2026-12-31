/* ==========================================================================
   ANEXO.JS — PDF anexado ao pagamento (nota fiscal)
   create(id): monta o campo dentro do elemento e devolve { set, value }.
   open(payment): abre o PDF salvo em outra aba.
   ========================================================================== */

window.HT = window.HT || {};

HT.anexo = (() => {

  const { utils, storage } = HT;
  const MAX_FILE = 10 * 1024 * 1024;   // mesmo limite do bucket no Supabase

  /* A aba é aberta já no clique (depois da espera o navegador a bloquearia) */
  async function open(payment) {
    const tab = window.open('', '_blank');
    try {
      const url = await storage.getPaymentFileUrl(payment);
      if (tab) { tab.opener = null; tab.location.replace(url); }
      else window.location.href = url;
    } catch (err) {
      tab?.close();
      utils.showToast('Não foi possível abrir o PDF. Tente novamente.', 'error');
      console.error(err);
    }
  }

  /* Clipe mostrado nas listas de pagamentos que têm anexo */
  function button(p) {
    if (!p.filePath) return '';
    const name = utils.escapeHtml(p.fileName);
    return `<button type="button" class="action-btn action-btn--file" data-id="${p.id}" title="Abrir ${name}" aria-label="Abrir ${name}">
        <i class="fa-solid fa-paperclip"></i></button>`;
  }

  function create(id) {
    const root = document.getElementById(id);
    root.innerHTML = `
      <span class="form-label">Nota fiscal <span class="text-muted">(PDF, opcional)</span></span>
      <div class="mat-file">
        <i class="fa-solid fa-file-pdf" aria-hidden="true"></i>
        <button type="button" class="mat-file-name anexo-name"></button>
        <button type="button" class="action-btn action-btn--delete" title="Remover PDF" aria-label="Remover PDF"><i class="fa-solid fa-xmark"></i></button>
        <button type="button" class="btn btn--ghost btn--sm"></button>
        <input type="file" accept="application/pdf,.pdf" aria-label="Arquivo PDF da nota fiscal" hidden />
      </div>
      <span class="form-hint">Até 10 MB.</span>
      <span class="form-error" role="alert"></span>`;
    const nameBtn   = root.querySelector('.anexo-name');
    const removeBtn = root.querySelector('.action-btn--delete');
    const chooseBtn = root.querySelector('.btn');
    const input     = root.querySelector('input');
    const error     = root.querySelector('.form-error');

    let saved   = null;    // pagamento que já tem PDF
    let keep    = false;   // mantém o PDF salvo
    let newFile = null;    // PDF escolhido e ainda não enviado

    function sync() {
      const name = newFile?.name || (keep ? saved.fileName : '');
      nameBtn.textContent   = name || 'Nenhum arquivo';
      nameBtn.disabled      = newFile || !keep;    // só o PDF já salvo pode ser aberto
      nameBtn.title         = nameBtn.disabled ? name : 'Abrir PDF';
      removeBtn.hidden      = !name;
      chooseBtn.textContent = name ? 'Trocar' : 'Escolher PDF';
    }

    chooseBtn.addEventListener('click', () => input.click());
    nameBtn.addEventListener('click', () => open(saved));

    input.addEventListener('change', () => {
      const file = input.files[0];
      input.value = '';    // permite escolher o mesmo arquivo de novo
      if (!file) return;
      error.textContent = !/\.pdf$/i.test(file.name) ? 'Escolha um arquivo PDF.'
        : file.size > MAX_FILE ? 'O arquivo passa do limite de 10 MB.' : '';
      if (error.textContent) return;
      newFile = file;
      sync();
    });

    /* Remove primeiro o PDF recém-escolhido (volta ao salvo); depois, o salvo */
    removeBtn.addEventListener('click', () => {
      if (newFile) newFile = null;
      else keep = false;
      error.textContent = '';
      sync();
    });

    return {
      set(payment) {
        saved   = payment?.filePath ? payment : null;
        keep    = !!saved;
        newFile = null;
        error.textContent = '';
        sync();
      },
      /* Campos do PDF para storage.savePayment */
      value: () => ({
        file:         newFile,
        filePath:     keep ? saved.filePath : null,
        fileName:     saved?.fileName,
        fileSize:     saved?.fileSize,
        previousPath: saved?.filePath || null,
      }),
    };
  }

  return { create, open, button };
})();
