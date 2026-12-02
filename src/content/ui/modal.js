(() => {
  'use strict';
  const GP = globalThis.GP ??= {};

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  const paths = {
    folder: 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
    grid: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
    inbox: 'm3 14 3-9h12l3 9v5H3z M3 14h5l2 3h4l2-3h5',
    plus: 'M12 5v14 M5 12h14',
    more: 'M5 12h.02 M12 12h.02 M19 12h.02',
    close: 'm6 6 12 12 M18 6 6 18',
    check: 'm5 12 4 4 10-10',
    edit: 'm14 5 5 5 M4 20l5-1L20 8a2 2 0 0 0-5-5L4 14Z',
    up: 'm6 13 6-6 6 6 M12 7v12',
    down: 'm6 11 6 6 6-6 M12 17V5',
    trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 10v7 M14 10v7'
  };

  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', paths[name]);
    if (name === 'more') path.setAttribute('stroke-width', '3.5');
    svg.append(path);
    return svg;
  }

  function button(label, className, symbol, iconOnly = false) {
    const node = element('button', className);
    node.type = 'button';
    if (symbol) node.append(icon(symbol));
    if (iconOnly) {
      node.setAttribute('aria-label', label);
      node.title = label;
    } else {
      node.append(element('span', 'label', label));
    }
    return node;
  }

  function createModal(root, fallbackFocus) {
    const dialog = element('dialog');
    dialog.setAttribute('aria-labelledby', 'gp-dialog-title');
    root.append(dialog);
    let opener;
    let version = 0;

    dialog.addEventListener('close', () => {
      if (!dialog.open) (opener?.isConnected ? opener : fallbackFocus)?.focus();
    });
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });

    return function open(title, trigger) {
      if (!dialog.open) opener = trigger;
      const current = ++version;
      const heading = element('h2', '', title);
      heading.id = 'gp-dialog-title';
      const header = element('div', 'dialog-head');
      const close = button('Close', 'icon-button', 'close', true);
      close.onclick = () => dialog.close();
      header.append(heading, close);
      const body = element('div', 'dialog-body');
      const error = element('p', 'error');
      error.setAttribute('role', 'alert');
      dialog.replaceChildren(header, body, error);
      if (!dialog.open) dialog.showModal();

      let pending = false;
      return {
        body,
        close: () => dialog.close(),
        async submit(action) {
          if (pending) return;
          pending = true;
          error.textContent = '';
          body.inert = true;
          try {
            await action();
            if (current === version && dialog.open) dialog.close();
          } catch (err) {
            if (current === version && dialog.open) {
              error.textContent = err?.message || 'Could not save your change. Try again.';
            }
          } finally {
            body.inert = false;
            pending = false;
          }
        }
      };
    };
  }

  GP.treeUI = Object.freeze({element, icon, button, createModal});
})();
