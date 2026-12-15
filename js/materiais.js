/* ==========================================================================
   MATERIAIS.JS — Biblioteca de materiais das aulas, dividida em pastas
   O admin gerencia; o professor só consulta.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', async () => {

  const { utils, storage, modals } = HT;
  const esc = utils.escapeHtml;
  const $   = id => document.getElementById(id);

  const MAX_FILE = 50 * 1024 * 1024;   // mesmo limite do bucket no Supabase

  /* ====== Estado ====== */
  let folders   = [];
  let materials = [];
  let isAdmin   = false;
  let editing   = null;   // material aberto no formulário
  let editingFolder = null;
  let newFile   = null;   // PDF escolhido e ainda não enviado
  let keepFile  = false;  // mantém o PDF já salvo
  let onDelete  = null;   // ação do botão "Excluir" da confirmação
  let previewId = 0;      // descarta respostas de uma visualização já trocada

  /* ====== Pastas ====== */
  const findFolder = id => folders.find(f => f.id === id) || null;

  /* A pasta aberta fica no endereço (#id): recarregar e "voltar" funcionam */
  const currentFolder = () => findFolder(location.hash.slice(1));

  /* Da raiz até a pasta (o limite evita laço se houver dados inconsistentes) */
  function pathOf(folder) {
    const path = [];
    for (let f = folder; f && path.length < 50; f = findFolder(f.parentId)) path.unshift(f);
    return path;
  }

  const pathLabel = folder => pathOf(folder).map(f => f.name).join(' › ');
  const isInside  = (folderId, root) => !root || pathOf(findFolder(folderId)).includes(root);

  /* Todas as pastas com o caminho completo, em ordem; "except" tira uma pasta e o que há nela */
  function fillFolderSelect(select, selectedId, except = null) {
    select.innerHTML = '<option value="">Materiais (página inicial)</option>' + folders
      .filter(f => !except || !isInside(f.id, except))
      .map(f => ({ id: f.id, label: pathLabel(f) }))
      .sort((a, b) => compareText(a.label, b.label))
      .map(f => `<option value="${f.id}">${esc(f.label)}</option>`).join('');
    select.value = selectedId || '';
  }

  /* ====== Busca e ordem ====== */
  const normalize   = text => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  /* numeric: "Unit 2" vem antes de "Unit 10" */
  const compareText = (a, b) => a.localeCompare(b, 'pt-BR', { numeric: true });

  function sortItems(list, nameKey) {
    const [field, dir] = $('materialSort').value.split('-');
    const sign = dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) =>
      sign * (field === 'date' ? a.createdAt.localeCompare(b.createdAt) : compareText(a[nameKey], b[nameKey])));
  }

  /* ====== Lista ====== */
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  function formatSize(bytes) {
    return bytes < 1024 * 1024
      ? `${Math.max(1, Math.round(bytes / 1024))} KB`
      : `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
  }

  const isCanva = link => /(^|\.)canva\.(com|link)$/.test(new URL(link).hostname);

  function menuButton(name) {
    return !isAdmin ? '' : `
      <button class="action-btn mat-menu-btn" data-action="menu" aria-expanded="false" aria-label="Opções de ${esc(name)}"><i class="fa-solid fa-ellipsis-vertical"></i></button>`;
  }

  function folderCard(f) {
    const subs  = folders.filter(x => x.parentId === f.id).length;
    const items = materials.filter(m => m.folderId === f.id).length;
    const count = [subs && plural(subs, 'pasta', 'pastas'), items && plural(items, 'material', 'materiais')]
      .filter(Boolean).join(' · ') || 'Vazia';
    return `
      <div class="mat-folder" data-id="${f.id}">
        <a class="mat-folder-link" href="#${f.id}">
          <i class="fa-solid fa-folder" aria-hidden="true"></i>
          <span class="mat-folder-info">
            <span class="mat-folder-name" title="${esc(f.name)}">${esc(f.name)}</span>
            <span class="mat-folder-count">${count}</span>
          </span>
        </a>${menuButton(f.name)}
      </div>`;
  }

  function materialCard(m, showFolder) {
    const meta = [];
    if (m.link)     meta.push(`<i class="fa-solid fa-display"></i>${isCanva(m.link) ? 'Apresentação no Canva' : 'Link'}`);
    if (m.filePath) meta.push(`<i class="fa-solid fa-file-pdf"></i>PDF · ${formatSize(m.fileSize)}`);
    if (showFolder) meta.push(`<i class="fa-solid fa-folder"></i>${esc(pathLabel(findFolder(m.folderId)) || 'Sem pasta')}`);
    return `
      <div class="student-card mat-card" data-id="${m.id}" role="button" tabindex="0" aria-label="Ver ${esc(m.title)}">
        <div class="mat-card-title">${esc(m.title)}</div>
        ${m.description ? `<div class="mat-card-desc">${esc(m.description)}</div>` : ''}
        <div class="student-card-meta">
          ${meta.map(x => `<div class="student-card-meta-item">${x}</div>`).join('')}
        </div>
        <div class="student-card-footer">
          <span class="text-muted text-small">${utils.formatDate(utils.toLocalDate(m.createdAt))}</span>
          ${menuButton(m.title)}
        </div>
      </div>`;
  }

  function emptyState(filtering) {
    if (filtering) return `
      <div class="empty-state">
        <i class="fa-solid fa-magnifying-glass empty-state-icon"></i>
        <p class="empty-state-title">Nenhum material encontrado</p>
        <p class="empty-state-desc">Tente outra palavra ou mude o filtro.</p>
      </div>`;
    return `
      <div class="empty-state">
        <i class="fa-solid fa-folder-open empty-state-icon"></i>
        <p class="empty-state-title">${currentFolder() ? 'Esta pasta está vazia' : 'Nenhum material ainda'}</p>
        <p class="empty-state-desc">${isAdmin
          ? 'Adicione um PDF ou o link de uma apresentação.'
          : 'Os materiais adicionados pela escola aparecem aqui.'}</p>
      </div>`;
  }

  function renderPath(folder) {
    const path = pathOf(folder);
    $('materialPath').hidden = !path.length;
    $('materialPath').innerHTML = [{ id: '', name: 'Materiais' }, ...path].map((f, i) =>
      i === path.length
        ? `<span aria-current="page">${esc(f.name)}</span>`
        : `<a href="#${f.id}">${esc(f.name)}</a><i class="fa-solid fa-chevron-right" aria-hidden="true"></i>`).join('');
  }

  /* Sem busca nem filtro: só o que está direto na pasta.
     Com eles: procura também nas subpastas e mostra onde cada item está. */
  function render() {
    const folder = currentFolder();
    const words  = normalize($('materialSearch').value).split(/\s+/).filter(Boolean);
    const type   = $('materialType').value;
    const filtering = words.length > 0 || !!type;
    const matches   = text => words.every(w => normalize(text).includes(w));

    const shownFolders = type ? [] : folders.filter(f => words.length
      ? f !== folder && isInside(f.id, folder) && matches(f.name)
      : f.parentId === (folder?.id || null));
    const shown = materials.filter(m => filtering
      ? isInside(m.folderId, folder) && matches(`${m.title} ${m.description}`)
        && (!type || (type === 'pdf' ? m.filePath : m.link))
      : m.folderId === (folder?.id || null));

    renderPath(folder);
    $('foldersGrid').innerHTML   = sortItems(shownFolders, 'name').map(folderCard).join('');
    $('materialsGrid').innerHTML = shown.length
      ? sortItems(shown, 'title').map(m => materialCard(m, filtering)).join('')
      : (shownFolders.length ? '' : emptyState(filtering));
    $('materialsCount').textContent = shown.length ? plural(shown.length, 'material', 'materiais') : '';
  }

  async function load() {
    try {
      const [ctx, f, m] = await Promise.all([
        storage.getContext(), storage.getMaterialFolders(), storage.getMaterials(),
      ]);
      isAdmin = ctx.role === 'admin';
      folders = f;
      materials = m;
      render();
    } catch (err) {
      console.error(err);
      $('materialsGrid').innerHTML = `
        <div class="empty-state">
          <i class="fa-solid fa-triangle-exclamation empty-state-icon"></i>
          <p class="empty-state-title">Não foi possível carregar os materiais</p>
          <button class="btn btn--ghost btn--sm" data-action="retry">Tentar de novo</button>
        </div>`;
    }
  }

  /* ====== Visualização ====== */
  /* O Canva só abre dentro da página pelo link de visualização (/view ou /watch) */
  function canvaEmbed(link) {
    const url = new URL(link);
    const ok  = /(^|\.)canva\.com$/.test(url.hostname)
      && /^\/design\/[\w-]+\/(?:[\w-]+\/)?(?:view|watch)\/?$/.test(url.pathname);
    return ok ? `https://www.canva.com${url.pathname.replace(/\/$/, '')}?embed` : null;
  }

  function frameMessage(icon, title, desc = '') {
    $('previewFrame').innerHTML = `
      <div class="empty-state">
        <i class="fa-solid ${icon} empty-state-icon"></i>
        <p class="empty-state-title">${title}</p>
        ${desc ? `<p class="empty-state-desc">${desc}</p>` : ''}
      </div>`;
  }

  function showFrame(src, title) {
    const frame = document.createElement('iframe');
    frame.src   = src;
    frame.title = title;
    frame.allowFullscreen = true;
    $('previewFrame').replaceChildren(frame);
  }

  const actionLink = (href, icon, label, style, newTab = true) =>
    `<a class="btn btn--${style}" href="${esc(href)}" rel="noopener noreferrer"${newTab ? ' target="_blank"' : ''}><i class="fa-solid ${icon}"></i> ${label}</a>`;

  async function showPreview(material, kind) {
    const call = ++previewId;
    document.querySelectorAll('#previewTabs .tab').forEach(t => {
      t.classList.toggle('tab--active', t.dataset.kind === kind);
      t.setAttribute('aria-selected', t.dataset.kind === kind);
      t.onclick = () => showPreview(material, t.dataset.kind);
    });
    $('previewActions').innerHTML = '';

    if (kind === 'link') {
      const embed = canvaEmbed(material.link);
      const canva = isCanva(material.link);
      $('previewActions').innerHTML = actionLink(material.link, 'fa-arrow-up-right-from-square',
        canva ? 'Abrir no Canva' : 'Abrir link', 'primary');
      if (embed) showFrame(embed, material.title);
      else frameMessage('fa-display', 'Este link abre em outra aba',
        canva && isAdmin ? 'Para ver aqui dentro, use o link público de visualização do Canva (termina em /view).' : '');
      return;
    }

    frameMessage('fa-file-pdf', 'Carregando PDF...');
    try {
      const urls = await storage.getMaterialFileUrls(material);
      if (call !== previewId) return;
      $('previewActions').innerHTML =
        actionLink(urls.download, 'fa-download', 'Baixar PDF', 'ghost', false)
        + actionLink(urls.view, 'fa-arrow-up-right-from-square', 'Abrir em nova aba', 'primary');
      /* Navegadores de celular (Android) não mostram PDF dentro da página */
      if (navigator.pdfViewerEnabled === false) {
        frameMessage('fa-file-pdf', 'Este navegador não mostra PDF dentro da página', 'Use os botões abaixo para abrir ou baixar.');
      } else {
        showFrame(urls.view, material.title);
      }
    } catch (err) {
      console.error(err);
      if (call === previewId) frameMessage('fa-triangle-exclamation', 'Não foi possível abrir o PDF', 'Feche e tente de novo.');
    }
  }

  function openPreview(m) {
    $('previewTitle').textContent  = m.title;
    $('previewFolder').textContent = pathLabel(findFolder(m.folderId));
    $('previewDesc').textContent   = m.description;
    $('previewTabs').hidden = !(m.link && m.filePath);
    modals.open('previewOverlay');
    showPreview(m, m.link ? 'link' : 'pdf');
  }

  /* Ao fechar (botão, Esc ou clique fora), descarrega o conteúdo para parar vídeo e som */
  new MutationObserver(() => {
    if ($('previewOverlay').classList.contains('is-open')) return;
    previewId++;
    $('previewFrame').replaceChildren();
  }).observe($('previewOverlay'), { attributes: true, attributeFilter: ['class'] });

  /* ====== Formulário de material ====== */
  function syncFileField() {
    const name = newFile?.name || (keepFile ? editing.fileName : '');
    $('materialFileName').textContent = name || 'Nenhum arquivo';
    $('materialFileRemove').hidden    = !name;
    $('materialFileBtn').textContent  = name ? 'Trocar' : 'Escolher PDF';
  }

  function clearErrors(...ids) { ids.forEach(id => { $(id).textContent = ''; }); }

  function openMaterialForm(material = null) {
    editing  = material;
    newFile  = null;
    keepFile = !!material?.filePath;
    $('materialForm').reset();
    clearErrors('materialTitleError', 'materialLinkError', 'materialFileError');
    $('materialModalTitle').textContent = material ? 'Editar Material' : 'Novo Material';
    utils.setInputValue('materialTitle',       material?.title);
    utils.setInputValue('materialDescription', material?.description);
    utils.setInputValue('materialLink',        material?.link);
    fillFolderSelect($('materialFolder'), material ? material.folderId : currentFolder()?.id);
    syncFileField();
    modals.open('materialModalOverlay');
  }

  $('materialFileBtn').addEventListener('click', () => $('materialFile').click());

  $('materialFile').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';   // permite escolher o mesmo arquivo de novo
    if (!file) return;
    clearErrors('materialFileError');
    if (!/\.pdf$/i.test(file.name)) { $('materialFileError').textContent = 'Escolha um arquivo PDF.'; return; }
    if (file.size > MAX_FILE) { $('materialFileError').textContent = `O arquivo tem ${formatSize(file.size)}. O limite é 50 MB.`; return; }
    newFile = file;
    if (!utils.getInputValue('materialTitle')) utils.setInputValue('materialTitle', file.name.replace(/\.pdf$/i, '').slice(0, 150));
    syncFileField();
  });

  /* Remove primeiro o PDF recém-escolhido (volta ao salvo); depois, o salvo */
  $('materialFileRemove').addEventListener('click', () => {
    if (newFile) newFile = null;
    else keepFile = false;
    syncFileField();
  });

  /* Aceita o endereço sem https://; devolve null se não for um link da web */
  function parseLink(text) {
    try {
      const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
      return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? url.href : null;
    } catch { return null; }
  }

  async function withLoading(btnId, errorMsg, action) {
    const btn = $(btnId);
    if (btn.classList.contains('is-loading')) return;
    btn.classList.add('is-loading');
    try {
      await action();
    } catch (err) {
      console.error(err);
      utils.showToast(errorMsg, 'error');
    } finally {
      btn.classList.remove('is-loading');
    }
  }

  $('materialForm').addEventListener('submit', (e) => {
    e.preventDefault();
    clearErrors('materialTitleError', 'materialLinkError', 'materialFileError');

    const title    = utils.getInputValue('materialTitle');
    const linkText = utils.getInputValue('materialLink');
    const link     = linkText ? parseLink(linkText) : '';
    let valid = true;
    if (!title)        { $('materialTitleError').textContent = 'Informe o título.'; valid = false; }
    if (link === null) { $('materialLinkError').textContent  = 'Link inválido. Copie o endereço completo.'; valid = false; }
    if (!linkText && !newFile && !keepFile) {
      $('materialFileError').textContent = 'Adicione um link ou um PDF.';
      valid = false;
    }
    if (!valid) return;

    const previous = editing;
    withLoading('materialSave', 'Erro ao salvar o material. Tente novamente.', async () => {
      await storage.saveMaterial({
        id: previous?.id, title, link,
        description: utils.getInputValue('materialDescription'),
        folderId:    $('materialFolder').value || null,
        file:        newFile,
        filePath:    keepFile ? previous.filePath : null,
        fileName:    previous?.fileName,
        fileSize:    previous?.fileSize,
      }, previous?.filePath);
      modals.close('materialModalOverlay');
      utils.showToast(previous ? 'Material atualizado!' : 'Material adicionado!', 'success');
      await load();
    });
  });

  /* ====== Formulário de pasta ====== */
  function openFolderForm(folder = null) {
    editingFolder = folder;
    $('folderForm').reset();
    clearErrors('folderNameError');
    $('folderModalTitle').textContent = folder ? 'Editar Pasta' : 'Nova Pasta';
    utils.setInputValue('folderName', folder?.name);
    fillFolderSelect($('folderParent'), folder ? folder.parentId : currentFolder()?.id, folder);
    modals.open('folderModalOverlay');
  }

  $('folderForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name     = utils.getInputValue('folderName');
    const parentId = $('folderParent').value || null;
    const repeated = folders.some(f => f.id !== editingFolder?.id && f.parentId === parentId
      && normalize(f.name) === normalize(name));
    $('folderNameError').textContent = !name ? 'Informe o nome.'
      : repeated ? 'Já existe uma pasta com esse nome aqui.' : '';
    if (!name || repeated) return;

    withLoading('folderSave', 'Erro ao salvar a pasta. Tente novamente.', async () => {
      await storage.saveMaterialFolder({ id: editingFolder?.id, name, parentId });
      modals.close('folderModalOverlay');
      utils.showToast(editingFolder ? 'Pasta atualizada!' : 'Pasta criada!', 'success');
      await load();
    });
  });

  /* ====== Excluir ====== */
  function confirmDelete(text, action) {
    $('matDeleteDesc').textContent = text;
    onDelete = action;
    modals.open('matDeleteOverlay');
  }

  function confirmDeleteMaterial(m) {
    confirmDelete(`Excluir "${m.title}"? ${m.filePath ? 'O PDF também será apagado. ' : ''}Esta ação não pode ser desfeita.`,
      () => storage.deleteMaterial(m));
  }

  function confirmDeleteFolder(f) {
    const hasContent = folders.some(x => x.parentId === f.id) || materials.some(m => m.folderId === f.id);
    const parent     = findFolder(f.parentId);
    confirmDelete(`Excluir a pasta "${f.name}"?`
      + (hasContent ? ` O conteúdo não será apagado: vai para ${parent ? `a pasta "${parent.name}"` : 'a página inicial de Materiais'}.` : ''),
      () => storage.deleteMaterialFolder(f));
  }

  $('matDeleteConfirm').addEventListener('click', () =>
    withLoading('matDeleteConfirm', 'Erro ao excluir. Tente novamente.', async () => {
      await onDelete();
      modals.close('matDeleteOverlay');
      utils.showToast('Excluído.', 'warning');
      await load();
    }));

  /* ====== Menu de três pontos ====== */
  /* Um só menu para todos os cards, na camada superior (popover): não é cortado
     pelo card e já fecha com Esc ou clique fora */
  const menu   = $('itemMenu');
  const isOpen = () => menu.matches(':popover-open');
  let menuBtn     = null;    // botão que abriu o menu
  let menuActions = null;    // { edit, delete } do item
  let closing     = false;   // clique no mesmo botão com o menu aberto: só fecha

  document.addEventListener('pointerdown', (e) => {
    closing = isOpen() && !!menuBtn?.contains(e.target);
  });

  function toggleMenu(btn, actions) {
    if (closing) { closing = false; return; }
    menuBtn     = btn;
    menuActions = actions;
    menu.showPopover();
    btn.setAttribute('aria-expanded', 'true');
    /* Alinhado à direita do botão; sobe se não couber embaixo */
    const b = btn.getBoundingClientRect();
    const below = b.bottom + 4;
    menu.style.left = `${Math.max(8, b.right - menu.offsetWidth)}px`;
    menu.style.top  = `${below + menu.offsetHeight > innerHeight - 8 ? b.top - 4 - menu.offsetHeight : below}px`;
    menu.querySelector('button').focus({ preventScroll: true });
  }

  menu.addEventListener('beforetoggle', (e) => {
    if (e.newState === 'closed') menuBtn?.setAttribute('aria-expanded', 'false');
  });

  menu.addEventListener('click', (e) => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    menu.hidePopover();
    menuActions[action]();
  });

  /* O menu não acompanha a página */
  ['scroll', 'resize'].forEach(type =>
    window.addEventListener(type, () => { if (isOpen()) menu.hidePopover(); }, { capture: true, passive: true }));

  /* ====== Eventos ====== */
  $('foldersGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="menu"]');
    if (!btn) return;
    const folder = findFolder(btn.closest('.mat-folder').dataset.id);
    toggleMenu(btn, { edit: () => openFolderForm(folder), delete: () => confirmDeleteFolder(folder) });
  });

  $('materialsGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (btn?.dataset.action === 'retry') { load(); return; }
    const m = materials.find(x => x.id === e.target.closest('.mat-card')?.dataset.id);
    if (!m) return;
    if (btn) toggleMenu(btn, { edit: () => openMaterialForm(m), delete: () => confirmDeleteMaterial(m) });
    else     openPreview(m);
  });

  $('materialsGrid').addEventListener('keydown', (e) => {
    if (!e.target.classList.contains('mat-card') || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    e.target.click();
  });

  document.querySelectorAll('[data-close]').forEach(btn =>
    btn.addEventListener('click', () => modals.close(btn.dataset.close)));

  $('addMaterialBtn').addEventListener('click', () => openMaterialForm());
  $('addFolderBtn').addEventListener('click',   () => openFolderForm());
  $('materialSearch').addEventListener('input', utils.debounce(render, 200));
  $('materialType').addEventListener('change', render);
  $('materialSort').addEventListener('change', render);

  /* Trocar de pasta limpa a busca, para mostrar o que há nela */
  window.addEventListener('hashchange', () => {
    $('materialSearch').value = '';
    $('materialType').value   = '';
    render();
  });

  await load();
});
