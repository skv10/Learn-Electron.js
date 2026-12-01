// =============================================================
// BUG LAB · renderer (a plain page script: no Node, no require)
//
// Two globals come from preloads:
//   window.bugLab         our preload.js
//   window.__electronLog  electron-log's preload (log.initialize() in main)
//
// 🐞 BUG 3 and BUG 4 live in this file. Find them with DevTools (lesson 02).
// =============================================================
const $ = (id) => document.getElementById(id);
const log = window.__electronLog; // .info / .warn / .error / .debug → main → main.log

// ---------- Lesson 05: errors in the PAGE go to the log file too ----------
// Without these two listeners, a page error only appears in DevTools,
// which your users never open. With them, it ends up in main.log.
window.addEventListener('error', (event) => {
  log.error('page: uncaught error', event.error?.stack ?? event.message);
});
window.addEventListener('unhandledrejection', (event) => {
  log.error('page: unhandled rejection', event.reason?.stack ?? String(event.reason));
});

// ---------- Notices from main ----------
let noticeTimer;
window.bugLab.onNotice(({ kind, text }) => {
  const el = $('notice');
  el.textContent = text;
  el.className = `notice ${kind}`;
  el.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (el.hidden = true), 8000);
});

// ---------- Header: app info (BUG 4) ----------
window.bugLab.getInfo().then((info) => {
  const major = info.electronVersion.split('.')[0];
  $('info').textContent = `${info.name} ${info.version} · Electron ${major} · pid ${info.pid}${info.inspectorUrl ? ' · 🔍 inspector on' : ''}`;
  $('logFile').textContent = `Log file: ${info.logFile}`;
  $('dumpDir').textContent = `Crash dumps: ${info.crashDumps}`;
});

// ---------- 1 · Main-process bugs ----------
$('count').addEventListener('click', async () => {
  const { words, lines, chars } = await window.bugLab.summarize($('text').value);
  $('countResult').textContent = `${words} words · ${lines} lines · ${chars} chars`;
});

$('measure').addEventListener('click', async () => {
  $('measureResult').textContent = 'measuring…';
  const { files, bytes } = await window.bugLab.measureFolder();
  $('measureResult').textContent = `${files} files · ${bytes.toLocaleString()} bytes`;
});

// ---------- 2 · Renderer bugs: the clock (BUG 3) ----------
let ticks = 0;
$('clockStart').addEventListener('click', () => {
  window.bugLab.onTick(() => {
    ticks += 1;
    $('ticks').textContent = String(ticks);
  });
  window.bugLab.startClock();
  log.info('clock started');
});
$('clockStop').addEventListener('click', () => {
  window.bugLab.stopClock();
  log.info(`clock stopped at ${ticks} ticks`);
});

// ---------- 3 · Native dialog ----------
$('export').addEventListener('click', async () => {
  const file = await window.bugLab.exportReport($('text').value);
  $('exportResult').textContent = file ? `saved to ${file}` : 'cancelled';
});

// ---------- 4 · Logging ----------
$('logInfo').addEventListener('click', () => log.info('page: info button clicked', { at: new Date().toISOString() }));
$('logWarn').addEventListener('click', () => log.warn('page: something looks odd'));
$('logError').addEventListener('click', () => log.error('page: something failed', new Error('example error')));
$('throwRenderer').addEventListener('click', () => {
  // Thrown inside a timer: nothing catches it → the 'error' listener above.
  setTimeout(() => JSON.parse('{ this is not json'));
});
$('throwMain').addEventListener('click', () => window.bugLab.trouble('main-throw'));
$('rejectMain').addEventListener('click', () => window.bugLab.trouble('main-reject'));

async function showLog() {
  const { lines } = await window.bugLab.readLog();
  $('log').textContent = lines.join('\n');
  $('log').scrollTop = $('log').scrollHeight;
}
$('showLog').addEventListener('click', showLog);

// ---------- 5 · Crashes ----------
$('crashRenderer').addEventListener('click', () => {
  log.warn('page: about to crash the renderer');
  setTimeout(() => window.bugLab.crashRenderer(), 100); // give the log line time to reach main
});
$('hangRenderer').addEventListener('click', () => {
  log.warn('page: freezing for 30 s');
  // Blocks the page's only JS thread: no clicks, no repaint, no IPC.
  // Chromium only calls the page 'unresponsive' when INPUT goes unanswered for
  // ~15 s, so type or click in the page while it's frozen (lesson 06).
  const until = Date.now() + 30_000;
  while (Date.now() < until) {
    /* busy */
  }
  log.info('page: unfrozen');
});
$('crashMain').addEventListener('click', () => window.bugLab.trouble('main-crash'));

async function listDumps() {
  const dumps = await window.bugLab.listCrashDumps();
  $('dumps').replaceChildren(
    ...(dumps.length === 0
      ? [Object.assign(document.createElement('li'), { textContent: 'none yet' })]
      : dumps.map((d) =>
          Object.assign(document.createElement('li'), {
            textContent: `${d.time}  ${(d.size / 1024).toFixed(0)} KB  ${d.file}`,
          }),
        )),
  );
}
$('listDumps').addEventListener('click', listDumps);

void showLog();
void listDumps();

// 🧪 TRY IT
// 1. In DevTools → Console, type `bugLab` and `__electronLog`. Then type
//    `require`. Why is that one undefined? (Phase 1: sandbox + contextIsolation.)
// 2. Console → top-left dropdown "top": switch to the preload's context
//    ("Electron Isolated Context"). What can you see from there?
// 3. Add `debugger;` as the first line of the 'count' click handler, reload
//    (Ctrl+R) with DevTools open and click the button.
