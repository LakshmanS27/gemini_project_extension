(() => {
  const GP = globalThis.GP ??= {};
  const prefix = 'gpf1.';
  const orderKey = prefix + 'order';
  const cacheKey = 'gpf-library-v1';
  const channel = 'gpf-library-v1';
  const projectKey = id => prefix + 'p.' + id;
  const chatKey = id => prefix + 'c.' + id;
  const idPattern = /^[a-zA-Z0-9_-]{1,256}$/;
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

  function requireValue(condition, message) {
    if (!condition) throw new Error(message);
  }

  function validId(value) {
    return typeof value === 'string' && idPattern.test(value) && !(value in Object.prototype);
  }

  function projectFields({ name, color }) {
    requireValue(typeof name === 'string' && name.trim().length > 0 && name.trim().length <= 80,
      'Enter a project name between 1 and 80 characters.');
    requireValue(typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color), 'Choose a valid project color.');
    return { name: name.trim(), color: color.toLowerCase() };
  }

  function decode(records) {
    const projects = [];
    const chats = Object.create(null);
    const order = new Map((records[orderKey] || []).map((id, index) => [id, index]));
    for (const [key, value] of Object.entries(records)) {
      if (key.startsWith(projectKey(''))) projects.push({ ...value, id: key.slice(projectKey('').length) });
      else if (key.startsWith(chatKey('')) && Object.hasOwn(records, projectKey(value.projectId))) {
        chats[key.slice(chatKey('').length)] = value;
      }
    }
    projects.sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity) || a.id.localeCompare(b.id));
    return { projects, chats };
  }

  function importLibrary(data) {
    requireValue(object(data) && data.version === 1 && Array.isArray(data.projects) && object(data.chats),
      'Choose a Gemini Project Folders backup with version 1.');
    const records = { [orderKey]: [] };
    for (const project of data.projects) {
      requireValue(object(project) && validId(project.id) && !Object.hasOwn(records, projectKey(project.id)),
        'The backup contains an invalid or duplicate project ID.');
      records[projectKey(project.id)] = projectFields(project);
      records[orderKey].push(project.id);
    }
    for (const [id, chat] of Object.entries(data.chats)) {
      requireValue(validId(id) && object(chat) && validId(chat.projectId) && Object.hasOwn(records, projectKey(chat.projectId)),
        'The backup contains an invalid chat or project reference.');
      requireValue(typeof chat.title === 'string' && chat.title.length <= 512 &&
        Number.isSafeInteger(chat.timestamp) && chat.timestamp >= 0, 'The backup contains invalid chat metadata.');
      records[chatKey(id)] = { projectId: chat.projectId, title: chat.title, timestamp: chat.timestamp };
    }
    return records;
  }

  function change(records, type, payload) {
    const next = { ...records };
    const requireProject = id => requireValue(validId(id) && Object.hasOwn(next, projectKey(id)), 'This project no longer exists.');
    const orderedIds = () => decode(records).projects.map(project => project.id);
    switch (type) {
      case 'create': {
        const id = crypto.randomUUID();
        next[projectKey(id)] = projectFields(payload);
        next[orderKey] = [...orderedIds(), id];
        break;
      }
      case 'update':
        requireProject(payload.id);
        next[projectKey(payload.id)] = projectFields(payload);
        break;
      case 'delete':
        requireProject(payload.id);
        delete next[projectKey(payload.id)];
        next[orderKey] = orderedIds().filter(id => id !== payload.id);
        for (const [key, chat] of Object.entries(next)) {
          if (key.startsWith(chatKey('')) && chat.projectId === payload.id) delete next[key];
        }
        break;
      case 'reorder': {
        const { id, beforeId } = payload;
        requireProject(id);
        if (beforeId !== null) requireProject(beforeId);
        if (beforeId === id) break;
        const order = orderedIds().filter(value => value !== id);
        order.splice(beforeId === null ? order.length : order.indexOf(beforeId), 0, id);
        next[orderKey] = order;
        break;
      }
      case 'assign': {
        const { chatId, projectId, title } = payload;
        requireValue(validId(chatId), 'Invalid chat ID.');
        if (projectId === null) delete next[chatKey(chatId)];
        else {
          requireProject(projectId);
          requireValue(typeof title === 'string', 'Invalid sidebar title.');
          next[chatKey(chatId)] = { projectId, title: title.trim().slice(0, 512), timestamp: Date.now() };
        }
        break;
      }
      case 'import': return importLibrary(payload.data);
      default: throw new Error('Unknown project action.');
    }
    return next;
  }

  async function request(type, payload) {
    const result = await chrome.runtime.sendMessage({ channel, type, payload });
    if (!result?.state) throw new Error(result?.error || 'Could not access the project library.');
    return result.state;
  }

  GP.model = {
    channel, cacheKey, decode, change,
    owns: key => key === orderKey || key.startsWith(projectKey('')) || key.startsWith(chatKey(''))
  };
  GP.manager = {
    read: () => request('read'),
    mutate: request,
    exportData: ({ projects, chats }) => ({ version: 1, projects, chats }),
    subscribe(callback) {
      const listener = (changes, area) => {
        const cache = changes[cacheKey]?.newValue;
        if (area === 'local' && cache) callback({ ...decode(cache.records), storageMode: cache.storageMode });
      };
      chrome.storage.onChanged.addListener(listener);
      return () => chrome.storage.onChanged.removeListener(listener);
    }
  };
})();
