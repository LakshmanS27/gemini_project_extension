(() => {
  'use strict';

  const type = 'application/x-gp-chat';
  globalThis.GP.chatDrag = function chatDrag(assign) {
    let current = null;
    function clear() { current = null; }
    function start(event, chat) {
      if (!event.dataTransfer || !chat) return;
      const token = crypto.randomUUID();
      current = {token, chat};
      event.dataTransfer.setData(type, token);
      event.dataTransfer.effectAllowed = 'move';
    }
    function drop(projectId, event) {
      const drag = current;
      clear();
      if (drag && event.dataTransfer?.getData(type) === drag.token) {
        return assign(drag.chat, projectId);
      }
    }
    return {start, drop, clear};
  };
})();
