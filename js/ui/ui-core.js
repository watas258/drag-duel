'use strict';
// ---- DD.UI: one registry for every HTML screen; blocking screens pause the canvas ------------------
//   DD.UI.register(name, { el, blocking: true, open(opts), close() })   el: the screen's root element (optional)
//   DD.UI.open(name, opts)  DD.UI.close(name)  DD.UI.top()  DD.UI.anyOpen()  DD.UI.has(name)  DD.UI.closeAll()
DD.UI = (() => {
  const reg = new Map(), stack = [];
  const resume = () => { if (!stack.some(n => reg.get(n).blocking !== false)) { paused = false; last = performance.now(); } };
  return {
    register(name, def) { reg.set(name, Object.assign({ blocking: true }, def)); },
    has: name => reg.has(name),
    isOpen: name => stack.includes(name),
    top: () => stack[stack.length - 1] || null,
    anyOpen: () => stack.length > 0,
    open(name, opts) {
      const d = reg.get(name);
      if (!d) { console.warn('[DD.UI] no screen', name); return; }
      if (d.blocking !== false) { paused = true; ptr = null; if (G) G.shake = 0; }
      if (!stack.includes(name)) stack.push(name);
      if (d.el) d.el.classList.add('show');
      if (d.open) d.open(opts || {});
      DD.bus.emit('ui:open', { name, opts });
    },
    close(name) {
      name = name || stack[stack.length - 1];
      const d = reg.get(name), i = stack.indexOf(name);
      if (!d || i < 0) return;
      stack.splice(i, 1);
      if (d.el) d.el.classList.remove('show');
      if (d.close) d.close();
      DD.bus.emit('ui:close', { name });
      resume();
    },
    closeAll() { while (stack.length) this.close(stack[stack.length - 1]); },
  };
})();
