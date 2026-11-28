const w = window.winApi;
const out = '#out';

windowsUi.init().then((me) => (ui.$('#me').textContent = `#${me.id}`));

document.querySelectorAll('[data-open]').forEach((b) =>
  b.addEventListener('click', () => ui.run(out, `open ${b.dataset.open}`, async () => `window #${await w.open(b.dataset.open)}`)),
);

w.onStateSaved((s) => ui.log(out, `saved bounds x=${s.x} y=${s.y} ${s.width}×${s.height}${s.isMaximized ? ' (maximized)' : ''}`));
ui.$('#state').addEventListener('click', () => ui.run(out, 'window state', () => w.getState()));
ui.$('#reset').addEventListener('click', () => ui.run(out, 'reset', () => w.resetState()));
