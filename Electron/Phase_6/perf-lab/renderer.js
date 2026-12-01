// =============================================================
// PERF LAB · renderer (plain page script; window.perfLab from preload.js,
// window.primes from jobs/primes.js)
// =============================================================
const $ = (id) => document.getElementById(id);
const api = window.perfLab;

api.rendererMark('page: DOMContentLoaded');

// ---------- The spinner: proof that the PAGE's thread is free ----------
// Turned by JavaScript (requestAnimationFrame), not by CSS: a CSS animation
// can keep running on the compositor thread even while JS is blocked.
let angle = 0;
let lastFrame = performance.now();
let worstFrame = 0; // longest gap between two frames during a job
(function frame() {
  // performance.now(), NOT requestAnimationFrame's timestamp argument: that is
  // when Chromium PLANNED the frame. After a freeze, the first frame still
  // carries a timestamp from before the freeze, so the gap showed up one
  // frame late (the E2E test caught it: "worst frame only 17 ms").
  const now = performance.now();
  worstFrame = Math.max(worstFrame, now - lastFrame);
  lastFrame = now;
  angle = (angle + 6) % 360;
  $('spinner').style.transform = `rotate(${angle}deg)`;
  requestAnimationFrame(frame);
})();

// ---------- Lesson 01: startup marks ----------
async function showMarks() {
  const marks = await api.getMarks();
  $('marks').replaceChildren(
    ...marks.map((m, i) => {
      const tr = document.createElement('tr');
      const delta = i === 0 ? m.at : m.at - marks[i - 1].at;
      tr.innerHTML = `<td></td><td class="num">${m.at}</td><td class="num ${delta > 200 ? 'bad' : ''}">+${delta}</td>`;
      tr.firstChild.textContent = m.name; // text, not HTML
      return tr;
    }),
  );
}
window.addEventListener('load', () => setTimeout(showMarks, 300)); // after main's deferred-work mark

$('useHeavy').addEventListener('click', async () => {
  const r = await api.useHeavyModule();
  $('heavyResult').textContent = r.alreadyLoaded
    ? `already loaded (at startup): ${r.tookMs} ms`
    : `loaded now, on first use: ${r.tookMs} ms. Click again: 0 ms (require caches modules)`;
});

// ---------- Lesson 02: ping main every 50 ms ----------
const pings = []; // { at, ms }
let jobWorstPing = 0;
(async function pingLoop() {
  for (;;) {
    const sent = performance.now();
    await api.ping(); // if main is busy, this await simply waits
    const ms = performance.now() - sent;
    pings.push({ at: performance.now(), ms });
    jobWorstPing = Math.max(jobWorstPing, ms);
    while (pings.length && pings[0].at < performance.now() - 10_000) pings.shift();
    await new Promise((r) => setTimeout(r, 50));
  }
})();

// Draw the last 10 s. Log scale, so 1 ms and 3000 ms both fit.
const canvas = $('latency');
const ctx = canvas.getContext('2d');
function draw() {
  const { width: w, height: h } = canvas;
  const now = performance.now();
  const y = (ms) => h - (Math.log10(Math.max(ms, 0.5)) + 0.5) / 4.5 * h; // 0.3 ms … 10 s
  ctx.clearRect(0, 0, w, h);
  ctx.font = '11px Consolas';
  for (const ms of [1, 10, 100, 1000]) {
    ctx.strokeStyle = '#3b3b52';
    ctx.beginPath();
    ctx.moveTo(0, y(ms));
    ctx.lineTo(w, y(ms));
    ctx.stroke();
    ctx.fillStyle = '#9399b2';
    ctx.fillText(`${ms} ms`, 4, y(ms) - 3);
  }
  ctx.strokeStyle = '#a6e3a1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  pings.forEach((p, i) => {
    const x = w - ((now - p.at) / 10_000) * w;
    i === 0 ? ctx.moveTo(x, y(p.ms)) : ctx.lineTo(x, y(p.ms));
  });
  ctx.stroke();
  const last = pings.at(-1);
  $('pingNow').textContent = last ? last.ms.toFixed(1) : '–';
  $('pingMax').textContent = pings.length ? Math.max(...pings.map((p) => p.ms)).toFixed(0) : '–';
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);

// ---------- Lesson 02: running the job ----------
const setProgress = (done) => ($('jobBar').style.width = `${Math.round(done * 100)}%`);
api.onJobProgress(({ done }) => setProgress(done));

/** ✅ In the page, but on another thread: a Web Worker. */
function runInWebWorker(limit) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('jobs/web-worker.js');
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') setProgress(data.done);
      if (data.type === 'result') {
        resolve(data.count);
        worker.terminate();
      }
    };
    worker.onerror = (e) => reject(new Error(e.message || 'worker failed to load'));
    worker.postMessage({ limit });
  });
}

async function runJob(mode) {
  const limit = Number($('limit').value);
  document.querySelectorAll('[data-mode]').forEach((b) => (b.disabled = true));
  $('jobLabel').textContent = `running: ${mode}…`;
  setProgress(0);
  // Let the label paint before a page-blocking job starts.
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50)));
  jobWorstPing = 0;
  worstFrame = 0;
  const started = performance.now();
  let result;
  try {
    if (mode === 'web-worker') result = { count: await runInWebWorker(limit) };
    else if (mode === 'renderer-sync') result = { count: window.primes.countPrimes(limit) }; // ❌ freezes the page
    else result = await api.runJob(mode, limit);
  } catch (err) {
    $('jobLabel').textContent = `✖ ${mode}: ${err.message}`;
    document.querySelectorAll('[data-mode]').forEach((b) => (b.disabled = false));
    return;
  }
  // Wait for one animation frame: after a page-blocking job, the spinner's
  // frame callback hasn't run yet, so worstFrame wouldn't include the freeze.
  await new Promise((r) => requestAnimationFrame(() => r()));
  // One more ping, so a job that blocked main is measured even if no ping was in flight.
  const sent = performance.now();
  await api.ping();
  jobWorstPing = Math.max(jobWorstPing, performance.now() - sent);
  const row = {
    mode,
    count: result.count,
    ms: Math.round(result.ms ?? performance.now() - started),
    worstPing: Math.round(jobWorstPing),
    worstFrame: Math.round(worstFrame),
  };
  addJobRow(row);
  $('jobLabel').textContent = `done: ${mode}`;
  setProgress(1);
  document.querySelectorAll('[data-mode]').forEach((b) => (b.disabled = false));
  window.lastJob = row; // for the E2E tests
}

const grade = (ms) => (ms > 200 ? 'bad' : ms > 50 ? 'meh' : 'good');
function addJobRow(r) {
  const tr = document.createElement('tr');
  tr.dataset.mode = r.mode;
  tr.innerHTML = `<td>${r.mode}</td><td class="num">${r.count.toLocaleString()}</td><td class="num">${r.ms}</td>
    <td class="num ${grade(r.worstPing)}">${r.worstPing}</td><td class="num ${grade(r.worstFrame)}">${r.worstFrame}</td>`;
  $('jobs').prepend(tr);
}
document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => runJob(b.dataset.mode)));

// ---------- Lesson 03: windows ----------
const LABELS = {
  openWindows: 'Open windows (BrowserWindow.getAllWindows())',
  leakedReferences: '❌ Window objects still referenced by main',
  leakedDestroyed: '   …of which already destroyed (closed)',
  helloListeners: "❌ ipcMain listeners on 'child:hello'",
  leakyTimers: '❌ Timers still running for leaky windows',
  cleanTimers: '✅ Timers still running for clean windows',
  destroyedErrors: '"Object has been destroyed" errors so far',
  lastError: 'Last error',
  warnings: 'Node warnings',
  mainHeapMB: 'Main process JS heap (MB)',
};
async function showStats(stats) {
  stats ??= await api.windowStats();
  $('windowStats').replaceChildren(
    ...Object.entries(LABELS).map(([key, label]) => {
      const tr = document.createElement('tr');
      const td1 = document.createElement('td');
      const td2 = document.createElement('td');
      td1.textContent = label;
      td2.textContent = Array.isArray(stats[key]) ? stats[key].join(' | ') || '–' : String(stats[key] || (stats[key] === 0 ? 0 : '–'));
      td2.className = 'mono';
      td2.dataset.stat = key;
      tr.append(td1, td2);
      return tr;
    }),
  );
}
$('cycleLeaky').addEventListener('click', async () => showStats(await api.cycleWindows('leaky', 10)));
$('cycleClean').addEventListener('click', async () => showStats(await api.cycleWindows('clean', 10)));
$('refreshStats').addEventListener('click', () => showStats());
$('gc').addEventListener('click', async () => {
  const r = await api.forceGc();
  $('gcResult').textContent = r.ok ? 'GC done' : r.reason;
  showStats();
});
setInterval(() => showStats(), 2000); // the error counter keeps climbing for leaky timers
showStats();

// ---------- Process metrics ----------
api.onMetrics((rows) => {
  $('metrics').replaceChildren(
    ...rows.map((m) => {
      const tr = document.createElement('tr');
      for (const [value, num] of [[m.type], [m.name], [m.pid, 1], [m.cpu, 1], [m.memoryMB, 1]]) {
        const td = document.createElement('td');
        td.textContent = String(value);
        if (num) td.className = 'num';
        tr.append(td);
      }
      return tr;
    }),
  );
});
