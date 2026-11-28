// =============================================================
// RENDERER: only uses window.api. It has no idea IPC exists;
// it just calls async functions. This is how your Angular
// ElectronService will feel.
// =============================================================
const $ = (id) => document.getElementById(id);

// ⚠️ GOTCHA: `const api = window.api` would CRASH this script with
// "Identifier 'api' has already been declared". contextBridge creates a
// global property `api`, and a top-level const in a classic <script> can't
// reuse that name. Use a different name (or ES modules / Angular, where
// top-level variables aren't global).
const bridge = window.api;

// Write text safely: textContent never interprets HTML (see exercise 04 on XSS)
function show(id, text, cls = '') {
  $(id).textContent = text;
  $(id).className = `out ${cls}`;
}

// ---------- Pattern 1 ----------
$('btn-add').addEventListener('click', async () => {
  const result = await bridge.add(Number($('a').value), Number($('b').value));
  show('out-add', `Main process returned: ${result}`);
});

$('btn-add-bad').addEventListener('click', async () => {
  try {
    await bridge.add('7', { hack: true }); // wrong types on purpose
  } catch (err) {
    // The error thrown in main.js arrives here as a rejected Promise
    show('out-add', err.message, 'err');
  }
});

$('btn-info').addEventListener('click', async () => {
  const info = await bridge.getAppInfo();
  show('out-info', JSON.stringify(info, null, 2));
});

$('btn-slow').addEventListener('click', async () => {
  show('out-slow', '⏳ Waiting for main... (the UI is still responsive, try typing)');
  try {
    show('out-slow', await bridge.slowTask(Number($('ms').value)), 'ok');
  } catch (err) {
    show('out-slow', err.message, 'err');
  }
});

// ---------- Pattern 2 ----------
$('btn-log').addEventListener('click', () => bridge.log('info', $('msg').value));
$('btn-title').addEventListener('click', () => bridge.setTitle($('msg').value));

// ---------- Pattern 3 ----------
bridge.onProgress((percent) => {
  $('progress').value = percent;
  $('progress-text').textContent = `${percent}%`;
  $('progress-text').className = 'mono';
});
bridge.onProgressDone((message) => {
  $('progress-text').textContent = message;
  $('progress-text').className = 'mono ok';
});
$('btn-progress').addEventListener('click', () => bridge.startProgress());

const unsubscribeClock = bridge.onClockTick((time) => {
  $('clock').textContent = time;
});
$('btn-clock').addEventListener('click', () => {
  unsubscribeClock(); // stop listening, the clock freezes
  $('clock').textContent += ' (unsubscribed)';
  $('btn-clock').disabled = true;
});
