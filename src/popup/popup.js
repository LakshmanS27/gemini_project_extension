(() => {
  const get = (id) => document.getElementById(id);
  const manager = GP.manager;
  let pendingBackup;
  let busy = false;

  function render(state) {
    const projects = state.projects.length;
    const chats = Object.keys(state.chats).length;
    get('counts').textContent = `${projects} project${projects === 1 ? '' : 's'} · ${chats} assigned chat${chats === 1 ? '' : 's'}`;
    get('mode').textContent = state.storageMode === 'sync' ? 'Chrome sync storage' : 'Saved locally';
  }

  function toggle(disabled) {
    for (const button of document.querySelectorAll('button')) button.disabled = disabled;
  }

  async function run(action) {
    if (busy) return;
    busy = true;
    toggle(true);
    get('status').textContent = '';
    try {
      await action();
    } catch (error) {
      get('status').textContent = error.message || 'Could not complete the operation.';
    } finally {
      busy = false;
      toggle(false);
    }
  }

  get('create').addEventListener('submit', (event) => {
    event.preventDefault();
    run(async () => {
      const name = get('name').value.trim();
      render(await manager.mutate('create', { name, color: GP.colors[0] }));
      get('name').value = '';
      get('status').textContent = `Created “${name}”.`;
    });
  });

  get('export').onclick = () => run(async () => {
    const backup = manager.exportData(await manager.read());
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'gemini-project-folders.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  function closeReview() {
    pendingBackup = undefined;
    get('review').hidden = true;
  }

  get('import').onclick = () => {
    closeReview();
    get('file').click();
  };
  get('file').onchange = () => run(async () => {
    const [file] = get('file').files;
    get('file').value = '';
    if (!file) return;
    if (file.size > 32 * 1024 * 1024) throw new Error('This file is too large to restore.');
    try {
      pendingBackup = JSON.parse(await file.text());
    } catch {
      throw new Error('Choose a valid JSON backup.');
    }
    get('question').textContent = `Replace your current folders and chat assignments with the backup from “${file.name}”?`;
    get('review').hidden = false;
    get('cancel').focus();
  });
  get('cancel').onclick = closeReview;
  get('replace').onclick = () => run(async () => {
    render(await manager.mutate('import', { data: pendingBackup }));
    closeReview();
    get('status').textContent = 'Library restored.';
  });

  const counts = get('show-counts');
  GP.countPreference.observe(show => { counts.checked = show; });
  counts.onchange = async () => {
    counts.disabled = true;
    try {
      await GP.countPreference.set(counts.checked);
    } catch (error) {
      counts.checked = !counts.checked;
      get('status').textContent = error.message;
    } finally {
      counts.disabled = false;
    }
  };
  manager.subscribe(render);
  run(async () => render(await manager.read()));
})();
