(() => {
  const GP = globalThis.GP ??= {};
  GP.colorNames = Object.freeze({
    '#6554c0': 'Violet', '#4779b1': 'Blue', '#188779': 'Teal', '#639348': 'Green',
    '#b27622': 'Amber', '#bf6454': 'Coral', '#b25585': 'Rose', '#807587': 'Slate'
  });
  GP.colors = Object.freeze(Object.keys(GP.colorNames));

  const countsKey = 'gpf-show-counts';
  GP.countPreference = {
    set: show => chrome.storage.local.set({[countsKey]: show}),
    observe(callback) {
      let changed = false;
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && Object.hasOwn(changes, countsKey)) {
          changed = true;
          callback(changes[countsKey].newValue !== false);
        }
      });
      chrome.storage.local.get(countsKey).then(values => {
        if (!changed) callback(values[countsKey] !== false);
      }).catch(() => {});
    }
  };

  GP.chatId = (href) => {
    try {
      const url = new URL(href, 'https://gemini.google.com/');
      if (url.origin !== 'https://gemini.google.com') return null;
      return /^(?:\/u\/\d+)?\/app\/([a-zA-Z0-9_-]+)\/?$/.exec(url.pathname)?.[1] ?? null;
    } catch {
      return null;
    }
  };

  GP.theme = () => {
    for (const element of [document.body, document.documentElement].filter(Boolean)) {
      const hint = [element.getAttribute('data-theme'), element.getAttribute('theme'), element.className].join(' ');
      const theme = hint.match(/(?:^|[\s_-])(dark|light)(?:$|[\s_-])/i);
      if (theme) return theme[1].toLowerCase();
    }
    for (const element of [document.body, document.documentElement].filter(Boolean)) {
      const rgb = getComputedStyle(element).backgroundColor.match(/[\d.]+/g)?.map(Number);
      if (rgb?.length >= 3 && (rgb[3] ?? 1) > 0.5) {
        return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2] < 128 ? 'dark' : 'light';
      }
    }
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  };
})();
