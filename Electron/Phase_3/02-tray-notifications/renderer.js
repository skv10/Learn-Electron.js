const api = window.trayApi; // safe here: this file has no other `api` global
const out = '#out';

api.onLog((line) => ui.log(out, `[main] ${line}`));
api.onStatus((s) => (ui.$('#status').textContent = s));
api.onNotificationClicked((title) => ui.log(out, `page heard: notification "${title}" was clicked`));

document.querySelectorAll('[data-status]').forEach((btn) =>
  btn.addEventListener('click', () => ui.run(out, `status ${btn.dataset.status}`, () => api.setStatus(btn.dataset.status))),
);

ui.$('#close-to-tray').addEventListener('change', (e) => api.setCloseToTray(e.target.checked));
ui.$('#hide').addEventListener('click', () => api.hideWindow());

const values = () => [ui.$('#n-title').value, ui.$('#n-body').value, ui.$('#n-silent').checked];

ui.$('#notify-main').addEventListener('click', () => ui.run(out, 'notify (main)', () => api.notify(...values())));

ui.$('#notify-later').addEventListener('click', () => {
  ui.log(out, 'notification in 5 s: hide or minimise the window now, then click the toast');
  setTimeout(() => api.notify(...values()), 5000);
});

ui.$('#notify-web').addEventListener('click', async () => {
  // The standard web API. Electron grants the permission automatically
  // (unless you deny it with setPermissionRequestHandler, Phase 1 rule 6).
  const [title, body, silent] = values();
  const n = new Notification(title, { body, silent });
  n.onclick = () => ui.log(out, 'web notification clicked (this event only exists in the page)');
  ui.log(out, `web Notification created, permission = ${Notification.permission}`);
});

ui.$('#progress').addEventListener('click', () => ui.run(out, 'fake download', () => api.progress()));

let unread = 0;
ui.$('#badge').addEventListener('click', async () => {
  unread = await api.badge(unread + 1);
  ui.$('#badge-count').textContent = unread;
  ui.log(out, `badge = ${unread} (Windows: red dot on the taskbar button)`);
});
ui.$('#badge-clear').addEventListener('click', async () => {
  unread = await api.badge(0);
  ui.$('#badge-count').textContent = unread;
});

ui.$('#flash').addEventListener('click', () => api.flash());
