(() => {
  'use strict';
  const GP = globalThis.GP;
  const {element, icon, button, createModal} = GP.treeUI;
  const folderType = 'application/x-gp-project';
  const chatType = 'application/x-gp-chat';

  GP.projectTree = function projectTree({onFilter, onChatDrop}) {
    const host = document.createElement('gemini-project-folders');
    GP.countPreference.observe(show => host.toggleAttribute('data-hide-counts', !show));
    const root = host.attachShadow({mode: 'open'});
    const css = element('link');
    css.rel = 'stylesheet';
    css.href = chrome.runtime.getURL('src/content/ui/styles.css');
    const panel = element('section', 'panel');
    panel.setAttribute('aria-label', 'Project folders');
    const header = element('div', 'header');
    const add = button('Create project', 'icon-button add', 'plus', true);
    header.append(element('h2', 'heading', 'Projects'), add);
    const filters = element('div', 'filters');
    const list = element('div', 'project-list');
    const status = element('p', 'status');
    status.setAttribute('role', 'status');
    let noticeTimeout;
    function notify(message) {
      clearTimeout(noticeTimeout);
      status.textContent = message;
      noticeTimeout = setTimeout(() => { status.textContent = ''; }, 4500);
    }
    const empty = button('Create your first project', 'empty-create', 'plus');
    empty.onclick = () => edit(null, empty);
    panel.append(header, filters, list, empty, status);
    root.append(css, panel);
    const open = createModal(root, add);
    let state = {projects: [], chats: {}};
    let activeFilter;
    let draggedId = null;
    const rows = new Map();

    function mutate(type, payload) {
      return GP.manager.mutate(type, payload);
    }

    function choose(label, symbol, action) {
      const choice = button(label, 'choice', symbol);
      choice.onclick = action;
      return choice;
    }

    function edit(project, trigger, onCreated) {
      const modal = open(project ? 'Edit project' : 'Create project', trigger);
      const form = element('form');
      const label = element('label', 'field', 'Project name');
      const name = element('input');
      name.type = 'text';
      name.maxLength = 80;
      name.required = true;
      name.autocomplete = 'off';
      name.placeholder = 'Project name';
      name.value = project?.name ?? '';
      name.oninput = () => name.setCustomValidity('');
      label.append(name);
      const colors = element('fieldset', 'palette');
      colors.append(element('legend', 'field-title', 'Folder color'));
      let color = project?.color ?? GP.colors[0];
      for (const shade of new Set([color, ...GP.colors])) {
        const swatch = element('label', 'swatch');
        swatch.style.setProperty('--folder', shade);
        const radio = element('input');
        radio.type = 'radio';
        radio.name = 'color';
        radio.value = shade;
        radio.checked = shade === color;
        const colorName = GP.colorNames?.[shade] ?? shade;
        radio.setAttribute('aria-label', colorName);
        swatch.title = colorName;
        radio.onchange = () => { color = shade; };
        swatch.append(radio, icon('check'));
        colors.append(swatch);
      }
      const footer = element('div', 'footer');
      const cancel = button('Cancel', 'secondary');
      cancel.onclick = modal.close;
      const save = button(project ? 'Save changes' : onCreated ? 'Create & move' : 'Create project', 'primary');
      save.type = 'submit';
      footer.append(cancel, save);
      form.append(label, colors, footer);
      modal.body.append(form);
      form.onsubmit = event => {
        event.preventDefault();
        const value = name.value.trim();
        if (!value) {
          name.setCustomValidity('Enter a project name.');
          name.reportValidity();
          return;
        }
        modal.submit(async () => {
          const next = await (project
            ? mutate('update', {id: project.id, name: value, color})
            : mutate('create', {name: value, color}));
          if (onCreated) {
            project ??= next.projects.at(-1);
            await onCreated(project.id);
          }
        });
      };
      name.focus();
      name.select();
    }

    function confirmDelete(project, trigger) {
      const modal = open('Delete project?', trigger);
      modal.body.append(element('p', 'description', 'Chats in “' + project.name + '” will move to Unassigned.'));
      const footer = element('div', 'footer');
      const cancel = button('Cancel', 'secondary');
      cancel.onclick = modal.close;
      const remove = button('Delete project', 'danger');
      remove.onclick = () => modal.submit(() => mutate('delete', {id: project.id}));
      footer.append(cancel, remove);
      modal.body.append(footer);
      cancel.focus();
    }

    function options(id, trigger) {
      const index = state.projects.findIndex(project => project.id === id);
      if (index < 0) return;
      const project = state.projects[index];
      const modal = open(project.name, trigger);
      const actions = element('div', 'choices');
      const change = choose('Edit project', 'edit', () => edit(project, trigger));
      function shift(direction) {
        const position = state.projects.findIndex(item => item.id === id);
        if (position < 0 || !state.projects[position + direction]) return;
        const beforeId = state.projects[position + (direction < 0 ? -1 : 2)]?.id ?? null;
        modal.submit(() => mutate('reorder', {id, beforeId}));
      }
      const up = choose('Move up', 'up', () => shift(-1));
      const down = choose('Move down', 'down', () => shift(1));
      up.disabled = index === 0;
      down.disabled = index === state.projects.length - 1;
      const remove = choose('Delete project', 'trash', () => confirmDelete(project, trigger));
      remove.classList.add('destructive');
      actions.append(change, up, down, remove);
      modal.body.append(actions);
      change.focus();
    }

    function createRow(id, title, symbol) {
      const row = element('div', 'row');
      const select = button(title, 'select', symbol);
      const label = select.querySelector('.label');
      select.onclick = () => onFilter(id);
      row.append(select);
      const count = element('span', 'count');
      let more;
      if (id) select.append(count);
      if (id) {
        more = button('Project actions', 'icon-button more', 'more', true);
        more.setAttribute('aria-haspopup', 'dialog');
        more.onclick = () => options(id, more);
        row.append(more);
        select.draggable = true;
        select.ondragstart = event => {
          draggedId = id;
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData(folderType, 'move');
        };
        select.ondragend = () => {
          draggedId = null;
          for (const entry of rows.values()) entry.row.removeAttribute('data-drop');
        };
      }

      if (id !== null) {
        function target(event) {
          const types = event.dataTransfer?.types ?? [];
          if (types.includes(chatType)) return 'chat';
          if (id && draggedId && id !== draggedId && types.includes(folderType)) {
            const bounds = row.getBoundingClientRect();
            return event.clientY > bounds.top + bounds.height / 2 ? 'after' : 'before';
          }
          return null;
        }
        row.ondragover = event => {
          const position = target(event);
          if (!position) return;
          event.preventDefault();
          event.stopPropagation();
          event.dataTransfer.dropEffect = 'move';
          row.dataset.drop = position;
        };
        row.ondragleave = event => {
          if (!row.contains(event.relatedTarget)) row.removeAttribute('data-drop');
        };
        row.ondrop = event => {
          const position = target(event);
          row.removeAttribute('data-drop');
          if (!position) return;
          event.stopPropagation();
          event.preventDefault();
          if (position === 'chat') {
            Promise.resolve(onChatDrop(id || null, event)).catch(err => notify(err.message));
          } else {
            const index = state.projects.findIndex(item => item.id === id);
            const beforeId = position === 'after' ? state.projects[index + 1]?.id ?? null : id;
            if (draggedId !== beforeId) mutate('reorder', {id: draggedId, beforeId}).catch(err => notify(err.message));
          }
        };
      }
      return {row, select, label, count, more};
    }

    const all = createRow(null, 'All chats', 'grid');
    const unassigned = createRow('', 'Unassigned', 'inbox');
    filters.append(all.row, unassigned.row);
    add.setAttribute('aria-haspopup', 'dialog');
    add.onclick = () => edit(null, add);

    function update(next, filter) {
      if (state === next && filter === activeFilter) return;
      state = next;
      activeFilter = filter;
      empty.hidden = state.projects.length > 0;
      all.select.setAttribute('aria-pressed', String(filter === null));
      unassigned.select.setAttribute('aria-pressed', String(filter === ''));
      const counts = new Map();
      for (const chat of Object.values(state.chats)) {
        counts.set(chat.projectId, (counts.get(chat.projectId) || 0) + 1);
      }
      const ids = new Set(state.projects.map(project => project.id));
      for (const [id, entry] of rows) {
        if (!ids.has(id)) {
          entry.row.remove();
          rows.delete(id);
        }
      }
      // Retain nodes across updates so focused controls and active drags survive.
      state.projects.forEach(({id, name, color}, index) => {
        let entry = rows.get(id);
        if (!entry) {
          entry = createRow(id, name, 'folder');
          rows.set(id, entry);
        }
        entry.row.style.setProperty('--folder', color);
        entry.label.textContent = name;
        entry.select.title = name;
        entry.select.setAttribute('aria-pressed', String(filter === id));
        entry.more.setAttribute('aria-label', 'Actions for ' + name);
        const assigned = counts.get(id) || 0;
        entry.count.textContent = String(assigned);
        entry.count.setAttribute('aria-label', assigned === 1 ? '1 chat' : assigned + ' chats');
        if (list.children[index] !== entry.row) list.insertBefore(entry.row, list.children[index] || null);
      });
    }

    function pickProject({title, projectId}, onPick, opener) {
      const modal = open('Move to project', opener);
      modal.body.append(element('p', 'description chat-title', title));
      const choices = element('div', 'choices');
      for (const item of [{id: null, name: 'Unassigned'}, ...state.projects]) {
        const choice = choose(item.name, item.id ? 'folder' : 'inbox', () => {
          modal.submit(() => onPick(item.id));
        });
        if (item.color) choice.style.setProperty('--folder', item.color);
        if (item.id === (projectId ?? null)) {
          choice.append(icon('check'));
          choice.setAttribute('aria-current', 'true');
        }
        choices.append(choice);
      }
      const create = choose('Create project', 'plus', () => edit(null, opener, onPick));
      create.classList.add('create-choice');
      if (!state.projects.length) {
        modal.body.append(element('p', 'description empty-hint', 'Create a project to organize this chat.'));
      }
      modal.body.append(choices, create);
      (choices.querySelector('[aria-current]') ?? choices.firstChild).focus();
    }

    function setTheme(theme) { host.dataset.theme = theme; }
    setTheme(GP.theme());
    return {host, update, setTheme, pickProject, notify, create: () => edit(null, add)};
  };
})();
