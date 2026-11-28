const os = window.osApi;
const out = '#out';

// ---------- Events pushed from main ----------
os.onEvent((e) => {
  const line = {
    'second-instance': () => `🔁 second launch blocked; its args: ${e.argv.slice(1).join(' ')}`,
    'deep-link': () => `🔗 deep link via ${e.how}: action="${e.action}" params=${JSON.stringify(e.params)}`,
    hotkey: () => `⌨ global hotkey ${e.hotkey} at ${e.at}`,
    power: () => `⚡ ${e.event} at ${e.at}`,
    theme: () => `🎨 OS theme is now ${e.dark ? 'dark' : 'light'}`,
  }[e.type];
  ui.log('#events', line ? line() : JSON.stringify(e));
});

// ---------- 1+2. Protocol ----------
async function refreshProtocol() {
  const { protocol, registered } = await os.protocolStatus();
  ui.$('#proto').textContent = `${protocol}://`;
  ui.$('#proto-status').textContent = registered ? 'registered for this app' : 'not registered';
  ui.$('#proto-status').className = registered ? 'ok' : 'muted';
}
ui.$('#proto-register').addEventListener('click', async () => {
  await ui.run(out, 'register protocol', () => os.registerProtocol());
  refreshProtocol();
});
ui.$('#proto-unregister').addEventListener('click', async () => {
  await ui.run(out, 'unregister protocol', () => os.unregisterProtocol());
  refreshProtocol();
});
ui.$('#proto-test').addEventListener('click', () => ui.run(out, 'deep link', () => os.testDeepLink(ui.$('#note').value)));
refreshProtocol();

// ---------- 3. shell ----------
ui.$('#open-url').addEventListener('click', () => ui.run(out, 'open URL', () => os.openUrl(ui.$('#url').value)));
ui.$('#open-bad').addEventListener('click', () => ui.run(out, 'open file:// URL', () => os.openUrl('file:///C:/Windows/System32/calc.exe')));
document.querySelectorAll('[data-file]').forEach((b) =>
  b.addEventListener('click', () => ui.run(out, `file ${b.dataset.file}`, () => os.fileDemo(b.dataset.file))),
);
ui.$('#userdata').addEventListener('click', () => ui.run(out, 'open userData', () => os.openUserData()));
ui.$('#beep').addEventListener('click', () => os.beep());

// ---------- 4. Clipboard ----------
const text = () => ui.$('#clip-text').value;
ui.$('#clip-text-btn').addEventListener('click', () => ui.run(out, 'copy text → clipboard now has', () => os.clipboardWrite('text', text())));
ui.$('#clip-html-btn').addEventListener('click', () => ui.run(out, 'copy text+HTML → clipboard now has', () => os.clipboardWrite('html', text())));
ui.$('#clip-shot').addEventListener('click', () => ui.run(out, 'screenshot', () => os.clipboardScreenshot()));
ui.$('#clip-clear').addEventListener('click', () => ui.run(out, 'clear clipboard', () => os.clipboardClear()));
ui.$('#clip-read').addEventListener('click', () =>
  ui.run(out, 'read clipboard', async () => {
    const r = await os.clipboardRead();
    ui.$('#clip-img').hidden = !r.image;
    if (r.image) ui.$('#clip-img').src = r.image; // a data: URL (allowed by the CSP's img-src)
    return { types: r.types, text: r.text, html: r.html.slice(0, 200), image: r.image ? 'yes (shown below)' : 'none' };
  }),
);

// ---------- 5. Hotkey ----------
ui.$('#hotkey').addEventListener('change', async (e) => {
  const r = await ui.run(out, 'global shortcut', () => os.toggleHotkey(e.target.checked));
  if (!r) e.target.checked = false;
});

// ---------- 6. System ----------
ui.$('#sysinfo').addEventListener('click', () => ui.run(out, 'system info', () => os.systemInfo()));
