(() => {
  'use strict';

  const GP = globalThis.GP;
  if (GP.sidebarMounted) return;
  GP.sidebarMounted = true;

  let state = {projects: [], chats: {}};
  let receivedChange = false;
  let sidebar = null;
  let listeners;
  let filter = null;
  let links = new Map();
  let selected = null;
  const hidden = new Set();
  const forcedDrag = new Map();
  const hiddenAttribute = 'data-gp-chat-hidden';
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`[${hiddenAttribute}] { display: none !important; }`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

  const drag = GP.chatDrag(assign);
  const tree = GP.projectTree({
    onFilter(value) { filter = value; applyState(); },
    onChatDrop(projectId, event) {
      drag.drop(projectId, event)?.catch(error => tree.notify(error.message));
    }
  });
  tree.host.dataset.gpSidebarUi = 'tree';

  // Keep one action next to the active link in tab order. The popover top layer
  // keeps it visible inside scrolling and transformed host layouts.
  const action = document.createElement('gemini-project-action');
  action.dataset.gpSidebarUi = 'action';
  action.popover = 'manual';
  const actionRoot = action.attachShadow({mode: 'open'});
  const style = document.createElement('style');
  style.textContent = `
    :host { all: initial; position: fixed !important; inset: auto !important;
      left: var(--gp-left) !important; top: var(--gp-top) !important; margin: 0 !important;
      border: 0 !important; padding: 0 !important; background: transparent !important; }
    button { display: grid; place-items: center; box-sizing: border-box; width: 30px; height: 30px;
      color: #364155; background: #edf1fa; border: 1px solid #c2cad8; border-radius: 9px;
      cursor: pointer; font: 600 17px/1 system-ui; }
    :host([data-theme=dark]) button { color: #d9e3f8; background: #303747; border-color: #535f74; }
    svg { fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linejoin: round; }
    button:focus-visible { outline: 2px solid #547aca; outline-offset: -3px; }`;
  const move = document.createElement('button');
  move.type = 'button';
  move.title = 'Move to project';
  move.setAttribute('aria-label', move.title);
  move.setAttribute('aria-haspopup', 'dialog');
  move.append(GP.treeUI.icon('folder'));
  const glyph = move.firstChild;
  glyph.setAttribute('width', '17');
  glyph.setAttribute('height', '17');
  actionRoot.append(style, move);

  function chat(anchor) {
    const key = links.get(anchor)?.id;
    // Gemini recycles anchor nodes. Verify the ID again at the event boundary.
    if (!key || !sidebar?.contains(anchor) || !GP.sidebar.isSidebarLink(anchor) || GP.chatId(anchor.href) !== key) return null;
    const title = (anchor.innerText || anchor.getAttribute('aria-label') || anchor.title || '').trim();
    return {chatId: key, title};
  }
  function assign(item, projectId) {
    return GP.manager.mutate('assign', {...item, projectId});
  }
  function dismiss() {
    selected = null;
    action.remove();
  }
  function place() {
    if (!selected || !selected.isConnected) return dismiss();
    const rect = selected.getBoundingClientRect();
    if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= innerHeight) return dismiss();
    const end = getComputedStyle(selected).direction === 'rtl' ? rect.left + 3 : rect.right - 33;
    action.style.setProperty('--gp-left', Math.max(0, Math.min(innerWidth - 30, end)) + 'px');
    action.style.setProperty('--gp-top', Math.max(0, rect.top + (rect.height - 30) / 2) + 'px');
  }
  function activate(anchor) {
    if (selected === anchor) return;
    selected = anchor;
    anchor.after(action);
    place();
    if (action.isConnected && !action.matches(':popover-open')) action.showPopover();
  }
  move.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    const item = chat(selected);
    if (item) tree.pickProject({...item, projectId: state.chats[item.chatId]?.projectId},
      projectId => assign(item, projectId), move);
  });

  function applyState() {
    if (filter && !state.projects.some(project => project.id === filter)) filter = null;
    tree.update(state, filter);
    const nextHidden = new Set();
    for (const {id, row} of links.values()) {
      if (filter !== null && (state.chats[id]?.projectId ?? '') !== filter) nextHidden.add(row);
      else if (row.hasAttribute(hiddenAttribute)) row.removeAttribute(hiddenAttribute);
    }
    for (const row of hidden) {
      if (!nextHidden.has(row)) {
        row.removeAttribute(hiddenAttribute);
        hidden.delete(row);
      }
    }
    for (const row of nextHidden) {
      if (!hidden.has(row)) {
        row.setAttribute(hiddenAttribute, '');
        hidden.add(row);
      }
    }
    if (selected && (!links.has(selected) || hidden.has(links.get(selected).row))) dismiss();
  }
  function bind(root) {
    listeners?.abort();
    dismiss();
    drag.clear();
    sidebar = root;
    if (!root) return;
    listeners = new AbortController();
    const {signal} = listeners;
    const linkAt = target => {
      const anchor = target instanceof Element && target.closest('a[href]');
      return links.has(anchor) ? anchor : null;
    };
    function enter(event) {
      const anchor = linkAt(event.target);
      if (anchor) activate(anchor);
    }
    function leave(event) {
      if (!selected || event.relatedTarget === action || selected.contains(event.relatedTarget)) return;
      if (event.type === 'pointerout' && [action, selected].includes(document.activeElement)) return;
      if (event.relatedTarget === tree.host) return;
      dismiss();
    }
    root.addEventListener('pointerover', enter, {signal});
    root.addEventListener('focusin', enter, {signal});
    root.addEventListener('pointerout', leave, {signal});
    root.addEventListener('focusout', leave, {signal});
    root.addEventListener('dragstart', event => drag.start(event, chat(linkAt(event.target))), {signal});
    window.addEventListener('dragend', drag.clear, {signal});
    window.addEventListener('scroll', dismiss, {capture: true, passive: true, signal});
    window.addEventListener('resize', dismiss, {passive: true, signal});
  }

  GP.sidebar.watch(root => {
    if (root !== sidebar) bind(root);
    if (!root) tree.host.remove();
    else {
      // Frameworks can clone a sidebar, including our hosts but excluding their shadows.
      for (const copy of root.querySelectorAll('[data-gp-sidebar-ui]')) {
        if (copy !== tree.host && copy !== action) copy.remove();
      }
      if (!GP.sidebar.mount(root, tree.host)) tree.host.remove();
    }
    links = root ? GP.sidebar.rows(root) : new Map();
    for (const [anchor, previous] of forcedDrag) {
      if (!links.has(anchor)) {
        if (anchor.getAttribute('draggable') === 'true') {
          if (previous === null) anchor.removeAttribute('draggable');
          else anchor.setAttribute('draggable', previous);
        }
        forcedDrag.delete(anchor);
      }
    }
    for (const anchor of links.keys()) {
      if (!anchor.draggable) {
        forcedDrag.set(anchor, anchor.getAttribute('draggable'));
        anchor.draggable = true;
      }
    }
    const theme = GP.theme();
    tree.setTheme(theme);
    action.dataset.theme = theme;
    applyState();
  });
  GP.manager.subscribe(next => {
    receivedChange = true;
    state = next;
    applyState();
  });
  GP.manager.read().then(next => {
    if (!receivedChange) { state = next; applyState(); }
  }).catch(error => tree.notify(error.message));
})();
