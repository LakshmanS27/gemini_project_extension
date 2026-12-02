(() => {
  'use strict';

  const GP = globalThis.GP;
  const landmarks = [
    'nav', 'aside', '[role="navigation"]', '[role="complementary"]',
    'mat-sidenav', 'bard-sidenav', 'side-navigation-v2', 'conversations-list', 'chat-history',
    ...['sidebar', 'history', 'conversations', 'chats'].flatMap(label =>
      ['section', 'div'].map(tag => `${tag}[aria-label*="${label}" i]`))
  ].join(',');
  const main = 'main,[role="main"]';
  const conversation = 'article,[role="log"],[contenteditable="true"],user-query,model-response,message-content,conversation-container';
  const chatLinks = 'a[href*="/app/"]';
  const owned = '[data-gp-sidebar-ui]';

  function isSidebarLink(anchor) {
    return !anchor.closest(conversation) && GP.chatId(anchor.href) !== null;
  }

  function findSidebar() {
    let best = null;
    let bestScore = 0;
    for (const element of document.querySelectorAll(landmarks)) {
      if (element.closest(`${conversation},[hidden],[aria-hidden="true"]`) ||
          element.querySelector('main,[role="main"],model-response,user-query')) continue;
      if (element.getBoundingClientRect().width < 180) continue;
      const named = /history|sidebar|conversations|chats/i.test(element.getAttribute('aria-label') || '');
      const nativeRail = element.matches('mat-sidenav,bard-sidenav,side-navigation-v2,conversations-list,chat-history');
      const newChat = element.querySelector('a[href$="/app"],a[href$="/app/"],button[aria-label*="new chat" i],a[aria-label*="new chat" i]');
      // Some SPA layouts put both the navigation and the transcript in main.
      // Require a sidebar-specific landmark there before considering its links.
      if (element.closest(main) && !(nativeRail || named || newChat)) continue;
      const hasChats = Array.from(element.querySelectorAll(chatLinks)).some(isSidebarLink);
      const score = (hasChats ? 8 : 0) + (nativeRail ? 4 : 0) + (named ? 2 : 0) + (newChat ? 1 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = element;
      }
    }
    return best;
  }

  function rows(root) {
    const result = new Map();
    for (const anchor of root.querySelectorAll(chatLinks)) {
      if (!isSidebarLink(anchor)) continue;
      // A list item may include Gemini's own menu beside the chat link.
      const item = anchor.closest('li,[role="listitem"],[role="treeitem"],conversation-item');
      const row = item && item !== root && root.contains(item) &&
        item.querySelectorAll(chatLinks).length === 1 ? item : anchor;
      result.set(anchor, {id: GP.chatId(anchor.href), row});
    }
    return result;
  }

  // Mount alongside the history rows, inside the full-width content column.
  // The outer Gemini sidebar can be a horizontal layout with a narrow icon rail.
  function mount(root, host) {
    const entries = [...rows(root).values()];
    const first = entries[0]?.row;
    const fallback = root.querySelector('a[href$="/app"],a[href$="/app/"],button[aria-label*="new chat" i]');
    const reference = first || fallback;
    if (!reference) return false;
    let parent = reference.parentElement;
    while (parent && parent !== root && entries.some(({row}) => !parent.contains(row))) {
      parent = parent.parentElement;
    }
    if (!parent || parent.getBoundingClientRect().width < 180) return false;
    let before = reference;
    while (before.parentElement !== parent) before = before.parentElement;
    // Keep a UL/OL valid by mounting immediately ahead of the list itself.
    if (parent.matches('ul,ol,[role="list"],[role="tree"]')) {
      before = parent;
      const heading = parent.previousElementSibling;
      if (heading?.matches('h1,h2,h3,h4,h5,h6,[role="heading"]')) before = heading;
      parent = parent.parentElement;
    }
    if (host.parentElement !== parent || host.nextElementSibling !== before) {
      parent.insertBefore(host, before);
    }
    return true;
  }

  function watch(reconcile) {
    let sidebar = null;
    let timer = 0;
    const sizeObserver = new ResizeObserver(schedule);
    function refresh() {
      timer = 0;
      const next = findSidebar();
      if (next !== sidebar) {
        sizeObserver.disconnect();
        if (next) sizeObserver.observe(next);
      }
      sidebar = next;
      reconcile(sidebar);
    }
    // Coalesce bursts and still reconcile during continuous SPA updates.
    function schedule() {
      if (!timer) timer = setTimeout(refresh, 75);
    }
    const observer = new MutationObserver(records => {
      for (const record of records) {
        const target = record.target;
        if (target.nodeType !== Node.ELEMENT_NODE || target.closest(conversation) || target.closest(owned)) continue;
        if (record.type === 'childList') {
          const changed = [...record.removedNodes, ...record.addedNodes];
          if (changed.every(node => node.nodeType !== Node.ELEMENT_NODE || node.matches(owned))) {
            // A removed project tree must be restored even when it was the only change.
            if (!record.removedNodes.length || !changed.some(node => node.nodeType === 1 &&
                node.matches('[data-gp-sidebar-ui="tree"]') && !node.isConnected)) continue;
          }
        }
        if (!sidebar?.isConnected || sidebar.contains(target) || target.contains(sidebar) ||
            target.matches(landmarks)) {
          schedule();
          break;
        }
      }
    });
    observer.observe(document.documentElement, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'hidden', 'aria-hidden', 'aria-label', 'draggable', 'class', 'style']
    });
    const themeObserver = new MutationObserver(schedule);
    for (const node of [document.documentElement, document.body].filter(Boolean)) {
      themeObserver.observe(node, {attributes: true});
    }
    const preference = matchMedia('(prefers-color-scheme: dark)');
    preference.addEventListener('change', schedule);
    window.addEventListener('pageshow', schedule);
    window.addEventListener('resize', schedule);
    document.addEventListener('transitionend', schedule, true);
    refresh();
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      sizeObserver.disconnect();
      themeObserver.disconnect();
      preference.removeEventListener('change', schedule);
      window.removeEventListener('pageshow', schedule);
      window.removeEventListener('resize', schedule);
      document.removeEventListener('transitionend', schedule, true);
    };
  }

  GP.sidebar = {rows, mount, watch, isSidebarLink};
})();
