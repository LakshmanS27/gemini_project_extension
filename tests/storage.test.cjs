const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const root = path.resolve(__dirname, '..');
function extension() {
  const data = { local: {}, sync: {} };
  const failures = { syncRead: false, syncWrite: false };
  let manager, context;
  const changed = new Set();
  const listeners = {
    addListener: fn => changed.add(fn),
    removeListener: fn => changed.delete(fn)
  };
  function area(name) {
    function write(items, remove = false) {
      if (name === 'sync' && failures.syncWrite) throw Error('QUOTA_BYTES');
      const changes = {};
      for (const [key, value] of Object.entries(items)) {
        changes[key] = { oldValue: data[name][key] };
        if (remove) delete data[name][key];
        else changes[key].newValue = data[name][key] = structuredClone(value);
      }
      for (const callback of changed) callback(changes, name);
    }
    return {
      MAX_ITEMS: 512, QUOTA_BYTES: 102400, QUOTA_BYTES_PER_ITEM: 8192,
      async get(key) {
        if (name === 'sync' && failures.syncRead) throw Error('Sync unavailable');
        return structuredClone(key ? { [key]: data[name][key] } : data[name]);
      },
      async set(values) { write(values); },
      async remove(keys) { write(Object.fromEntries(keys.map(key => [key, null])), true); }
    };
  }
  function start() {
    changed.clear();
    let message;
    const chrome = {
      storage: { local: area('local'), sync: area('sync'), onChanged: listeners },
      runtime: {
        id: 'test',
        onMessage: { addListener: handler => { message = handler; } },
        sendMessage: msg => new Promise(resolve => message(msg, { id: 'test' }, resolve))
      }
    };
    const load = file => vm.runInContext(readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
    context = vm.createContext({ chrome, crypto: webcrypto, TextEncoder, importScripts: (...files) => files.forEach(load) });
    load('background.js');
    manager = context.GP.manager;
  }
  start();
  return {
    get manager() { return manager; }, data, failures, start,
    idle: () => vm.runInContext('tail', context)
  };
}

test('serialized CRUD, reordering and atomic backup replacement', async () => {
  const { manager } = extension();
  await Promise.all(['One', 'Two', 'Three'].map(name => manager.mutate('create', { name, color: '#abcdef' })));
  const { projects } = await manager.read();
  assert.equal(projects.length, 3);
  const [one, two, three] = projects;
  let state = await manager.mutate('reorder', { id: three.id, beforeId: one.id });
  assert.deepEqual(Array.from(state.projects, p => p.id), [three.id, one.id, two.id]);
  await manager.mutate('assign', { chatId: 'chat_1', projectId: one.id, title: 'Sidebar title' });
  state = await manager.mutate('update', { id: one.id, name: 'Renamed', color: '#111111' });
  const backup = manager.exportData(state);
  const invalid = structuredClone(backup);
  invalid.chats.chat_1.projectId = 'missing-project';
  await assert.rejects(manager.mutate('import', { data: invalid }), /reference/);
  assert.equal((await manager.read()).chats.chat_1.projectId, one.id);
  state = await manager.mutate('delete', { id: one.id });
  assert.equal(state.chats.chat_1, undefined);
  state = await manager.mutate('import', { data: backup });
  assert.equal(state.chats.chat_1.title, 'Sidebar title');
  assert.equal(state.projects[1].name, 'Renamed');
  assert.equal(state.storageMode, 'sync');
});

test('quota fallback survives restart, preserves remote edits and replays deletions', async () => {
  const app = extension();
  const state = await app.manager.mutate('create', { name: 'A', color: '#000000' });
  const id = state.projects[0].id;
  await app.manager.mutate('assign', { chatId: 'old', projectId: id, title: 'Title' });
  await app.idle();
  app.failures.syncWrite = true;
  await app.manager.mutate('assign', { chatId: 'old', projectId: null });
  assert.equal((await app.manager.mutate('assign', { chatId: 'new', projectId: id, title: 'New' })).storageMode, 'local');
  await app.idle();
  app.start();
  app.failures.syncRead = true;
  assert.equal((await app.manager.read()).chats.new.title, 'New');
  app.data.sync['gpf1.c.remote'] = { projectId: id, title: 'Other device', timestamp: 1 };
  app.failures.syncRead = app.failures.syncWrite = false;
  const restored = await app.manager.read();
  assert.equal(restored.storageMode, 'sync');
  assert.deepEqual(Object.keys(restored.chats).sort(), ['new', 'remote']);
  assert.equal(app.data.sync['gpf1.c.old'], undefined);
  assert.equal(app.data.sync['gpf1.c.new'].title, 'New');
});

test('only explicitly supported backup fields are persisted', async () => {
  const { manager, data } = extension();
  const backup = {
    version: 1,
    projects: [{ id: 'p', name: 'Work', color: '#001122', extra: 'private' }],
    chats: { chat: { projectId: 'p', title: 'Title', timestamp: 0, extra: 'private' } }
  };
  await manager.mutate('import', { data: backup });
  assert.equal(JSON.stringify(data).includes('private'), false);
});

test('oversized replacement keeps the existing remote library and commits locally', async () => {
  const { manager, data } = extension();
  const previous = await manager.mutate('create', { name: 'Original', color: '#001122' });
  const backup = {
    version: 1,
    projects: [{ id: 'new', name: 'Imported', color: '#112233' }],
    chats: Object.fromEntries(Array.from({ length: 513 }, (_, i) =>
      ['c' + i, { projectId: 'new', title: '', timestamp: 1 }]))
  };
  const imported = await manager.mutate('import', { data: backup });
  assert.equal(imported.storageMode, 'local');
  assert.equal(Object.keys(imported.chats).length, 513);
  assert.equal(data.sync['gpf1.p.' + previous.projects[0].id].name, 'Original');
  assert.equal(data.sync['gpf1.p.new'], undefined);
});
