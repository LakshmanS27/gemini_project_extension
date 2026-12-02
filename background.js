importScripts('src/content/project-manager.js', 'src/utils/storage.js');

// A single writer orders mutations from popup windows, Gemini tabs, and sync.
let tail = Promise.resolve();
function run(edit) {
  const transaction = tail.then(() => GP.storage.transact(edit));
  tail = transaction.catch(() => {});
  return transaction;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || message?.channel !== GP.model.channel) return;
  const edit = message.type === 'read' ? undefined : records => GP.model.change(records, message.type, message.payload || {});
  run(edit).then(state => respond({ state }), error => respond({ error: error.message }));
  return true;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && Object.keys(changes).some(GP.model.owns)) run().catch(() => {});
});
