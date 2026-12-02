// Loaded only by the service worker. Chrome sync merges independent storage
// keys across devices, so editing one chat never replaces another chat's data.
(() => {
  const GP = globalThis.GP ??= {};
  const model = GP.model;
  const local = chrome.storage.local;
  const sync = chrome.storage.sync;
  function equal(left, right) {
    if (left === right) return true;
    if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
    const keys = Object.keys(left);
    return keys.length === Object.keys(right).length &&
      keys.every(key => Object.hasOwn(right, key) && equal(left[key], right[key]));
  }

  // Check the complete proposed sync area before removing data to make room.
  // Oversized imports stay intact locally and leave the previous remote backup
  // available to the user's other devices.
  function fitsSync(records) {
    const entries = Object.entries(records);
    if (entries.length > sync.MAX_ITEMS) return false;
    let total = 0;
    const encoder = new TextEncoder();
    for (const [key, value] of entries) {
      const bytes = encoder.encode(key + JSON.stringify(value)).byteLength;
      total += bytes;
      if (bytes > sync.QUOTA_BYTES_PER_ITEM || total > sync.QUOTA_BYTES) return false;
    }
    return true;
  }

  async function transact(edit) {
    let saved = (await local.get(model.cacheKey))[model.cacheKey];
    const pending = new Set(saved?.pending || []);
    let records = { ...saved?.records };
    let remote;
    let allRemote;

    try {
      allRemote = await sync.get(null);
      remote = Object.fromEntries(Object.entries(allRemote)
        .filter(([key]) => model.owns(key)));
    } catch {
      // The local mirror remains readable if the sync area is unavailable.
    }
    if (remote) {
      const merged = { ...remote };
      for (const key of pending) {
        if (Object.hasOwn(records, key)) merged[key] = records[key];
        else delete merged[key];
      }
      records = merged;
    }

    if (edit) {
      const next = edit(records);
      for (const key of new Set([...Object.keys(records), ...Object.keys(next)])) {
        if (!equal(records[key], next[key])) pending.add(key);
      }
      records = next;
    }

    // Journal before touching sync. A worker restart can replay both writes
    // and deletions. Only pending keys override incoming remote changes.
    let cache = { records, pending: [...pending], storageMode: 'local' };
    if (pending.size && !equal(cache, saved)) {
      await local.set({ [model.cacheKey]: cache });
      saved = cache;
    }
    if (remote) {
      const remove = [];
      const put = {};
      for (const key of pending) {
        if (equal(records[key], remote[key])) continue;
        if (Object.hasOwn(records, key)) put[key] = records[key];
        else remove.push(key);
      }
      try {
        const hasWrites = Object.keys(put).length > 0;
        let removeFirst = false;
        if (hasWrites && remove.length) {
          const proposed = { ...allRemote, ...put };
          removeFirst = !fitsSync(proposed);
          for (const key of remove) delete proposed[key];
          if (removeFirst && !fitsSync(proposed)) throw new Error('Sync capacity exceeded.');
        }
        if (removeFirst) await sync.remove(remove);
        if (hasWrites) await sync.set(put);
        if (!removeFirst && remove.length) await sync.remove(remove);
        cache = { records, pending: [], storageMode: 'sync' };
      } catch {
        // Includes item count, per-item, total byte, and write-rate quotas.
      }
    }
    if (!equal(cache, saved)) await local.set({ [model.cacheKey]: cache });
    return { ...model.decode(records), storageMode: cache.storageMode };
  }
  GP.storage = { transact };
})();
