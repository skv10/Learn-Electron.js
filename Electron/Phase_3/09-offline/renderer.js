const off = window.offlineApi;
const out = '#out';

const yesNo = (v) => (v === null ? '<span class="muted">unknown</span>' : v ? '<span class="ok">✔ yes</span>' : '<span class="err">✖ no</span>');

// ---------- Notes: server data, or cache + pending ----------
async function loadNotes() {
  const r = await off.list();
  ui.$('#source').textContent = r.source === 'server' ? 'from server' : 'from local cache';
  ui.$('#source').className = `tag ${r.source === 'server' ? 'ok' : 'warn'}`;
  ui.$('#stale').hidden = r.source === 'server';
  if (r.source !== 'server') {
    ui.$('#stale').textContent = `Offline (${r.error}). Showing data from ${r.fetchedAt ? new Date(r.fetchedAt).toLocaleTimeString() : 'never (empty cache)'}.`;
  }
  // Pending notes are shown too, so the user sees their own writes at once.
  ui.$('#notes').innerHTML =
    [...r.notes.map((n) => `<li>${ui.esc(n.text)}</li>`), ...r.pending.map((n) => `<li class="pending">${ui.esc(n.text)}</li>`)].join('') ||
    '<li class="muted">Nothing yet</li>';
}

// ---------- Sync status (pushed every second by main) ----------
off.onStatus((s) => {
  ui.$('#server-mode').textContent = s.serverMode;
  ui.$('#sig-nav').innerHTML = yesNo(navigator.onLine);
  ui.$('#sig-net').innerHTML = yesNo(s.netIsOnline);
  ui.$('#sig-server').innerHTML = yesNo(s.reachable) + (s.lastError ? ` <span class="muted">${ui.esc(s.lastError)}</span>` : '');
  ui.$('#outbox').innerHTML =
    s.outbox.map((i) => `<li><span class="mono muted">${i.id.slice(0, 8)}</span> ${ui.esc(i.text)}</li>`).join('') || '<li class="muted">Empty: everything is synced</li>';
  ui.$('#retry').textContent =
    s.pending && s.nextRetryInMs !== null ? `Retry #${s.attempt + 1} in ${(s.nextRetryInMs / 1000).toFixed(1)} s (exponential backoff)` : '';
});

off.onNotesUpdated(() => {
  ui.log(out, '✔ synced with the server');
  loadNotes();
});

// The page's own signal, for comparison (fires when Wi-Fi goes on/off).
window.addEventListener('online', () => ui.log(out, 'navigator: online event'));
window.addEventListener('offline', () => ui.log(out, 'navigator: offline event'));

// ---------- Actions ----------
document.querySelectorAll('[data-mode]').forEach((b) =>
  b.addEventListener('click', async () => {
    await ui.run(out, 'server mode', () => off.setServerMode(b.dataset.mode));
    loadNotes();
  }),
);

ui.$('#add').addEventListener('click', async () => {
  const text = ui.$('#text').value;
  const item = await ui.run(out, 'queued in outbox', async () => (await off.add(text)).id);
  if (item) {
    ui.$('#text').value = '';
    loadNotes();
  }
});
ui.$('#text').addEventListener('keydown', (e) => e.key === 'Enter' && ui.$('#add').click());
ui.$('#reload').addEventListener('click', loadNotes);
ui.$('#sync-now').addEventListener('click', () => off.syncNow());
ui.$('#reset').addEventListener('click', async () => {
  await ui.run(out, 'reset', () => off.reset());
  loadNotes();
});

loadNotes();
