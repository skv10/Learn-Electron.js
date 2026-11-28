const d = window.dialogApi;
const out = '#out';

document.querySelectorAll('[data-open]').forEach((b) =>
  b.addEventListener('click', () => ui.run(out, `open (${b.dataset.open})`, () => d.open(b.dataset.open))),
);
ui.$('#save').addEventListener('click', () => ui.run(out, 'save', () => d.save()));
document.querySelectorAll('[data-msg]').forEach((b) =>
  b.addEventListener('click', () => ui.run(out, `message (${b.dataset.msg})`, () => d.message(b.dataset.msg))),
);
ui.$('#error-box').addEventListener('click', () => ui.run(out, 'showErrorBox', () => d.errorBox()));
ui.$('#not-modal').addEventListener('click', () => ui.run(out, 'no parent', () => d.notModal()));

// ---------- Async vs sync ----------
let lastTick = 0;
d.onTick((n) => {
  lastTick = n;
  ui.$('#tick').textContent = n;
});
ui.$('#async').addEventListener('click', async () => {
  const before = lastTick;
  await ui.run(out, 'async box', () => d.async());
  ui.log(out, `  ticks received while it was open: ${lastTick - before}`);
});
ui.$('#sync').addEventListener('click', async () => {
  const before = lastTick;
  await ui.run(out, 'sync box', () => d.sync());
  // Main's setInterval couldn't run at all while blocked. Missed ticks are
  // SKIPPED, not delivered later: the counter simply resumes afterwards.
  ui.log(out, `  ticks received while it was open: ${lastTick - before} (main was frozen)`);
});

// ---------- Dirty tracking ----------
let dirty = false;
function setDirty(value) {
  if (value === dirty) return;
  dirty = value;
  d.setDirty(dirty);
  ui.$('#dirty').textContent = dirty ? '● unsaved changes: closing the window will ask' : 'clean';
  ui.$('#dirty').className = dirty ? 'warn' : 'muted';
}
ui.$('#doc').addEventListener('input', () => setDirty(true));
ui.$('#mark-saved').addEventListener('click', () => setDirty(false));
