// One page for every child window kind; ?kind=... decides what it shows.
const kind = new URLSearchParams(location.search).get('kind') ?? 'normal';

const EXPLAIN = {
  normal: 'An independent window. Closing the main window does NOT close it.',
  child: 'parent: mainWindow → stays above its parent, closes with it. The parent is still usable.',
  modal: 'parent + modal: true → the parent is disabled until this closes. Try clicking it.',
  frameless: 'frame: false → no OS title bar. The bar above is HTML: drag it to move, the buttons call win.minimize() etc. via IPC.',
  overlay: "titleBarStyle: 'hidden' + titleBarOverlay → the bar above is HTML, but the min/max/close buttons are native, drawn by Windows.",
};

document.body.classList.add(kind);
ui.$('#heading').textContent = `${kind[0].toUpperCase() + kind.slice(1)} window`;
ui.$('#explain').textContent = EXPLAIN[kind] ?? '';

windowsUi.init().then((me) => {
  document.title = `#${me.id} ${kind}`;
  ui.$('#title').textContent = `Window #${me.id} · ${kind}`;
});

if (kind === 'frameless' || kind === 'overlay') ui.$('#titlebar').hidden = false;

if (kind === 'frameless') {
  ui.$('#controls').hidden = false;
  ui.$('#controls').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    window.winApi.control(btn.dataset.action);
    if (btn.dataset.action === 'top') btn.classList.toggle('active');
  });
  // Main tells us when the window is maximised (also via double-click on the bar).
  window.winApi.onMaximized((max) => (ui.$('#max-btn').textContent = max ? '❐' : '□'));
}
