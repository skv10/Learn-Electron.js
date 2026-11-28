// Tiny renderer helpers shared by every exercise page (not an Electron
// concept). Loaded with <script src="../shared/ui.js"> before renderer.js.
// Everything hangs off one global, `ui`, to avoid the "Identifier has
// already been declared" clash from Phase 1.
window.ui = {
  $: (sel) => document.querySelector(sel),

  /** Prepend a timestamped line to a <pre class="out">. */
  log(target, ...parts) {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    const text = parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p, null, 2))).join(' ');
    el.textContent = `${new Date().toLocaleTimeString()}  ${text}\n` + el.textContent;
  },

  /** Run an async action, log the result or the error. */
  async run(target, label, fn) {
    try {
      const result = await fn();
      ui.log(target, `✔ ${label}:`, result === undefined ? 'done' : result);
      return result;
    } catch (err) {
      ui.log(target, `✖ ${label}: ${err.message}`);
    }
  },

  /** Escape text before putting it into innerHTML. */
  esc: (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
};
