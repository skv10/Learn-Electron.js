// =============================================================
// RENDERER: shows what main reports. Nothing packaging-specific here;
// the interesting code is in main.js and electron-builder.yml.
// =============================================================
const api = window.lab; // not "const lab": see Phase 3 gotcha #3

const $ = (id) => document.getElementById(id);

function cell(text, className) {
  const td = document.createElement('td');
  td.textContent = text;
  if (className) td.className = className;
  return td;
}

function row(table, label, value, className) {
  const tr = document.createElement('tr');
  const th = document.createElement('th');
  th.textContent = label;
  tr.append(th, cell(value, `mono ${className ?? ''}`));
  table.append(tr);
}

// ---------- 1. Info ----------
async function showInfo() {
  const info = await api.info();
  $('version').textContent = `v${info.version}`;
  $('mode').textContent = info.isPackaged ? 'packaged' : 'dev';
  $('mode').classList.add(info.isPackaged ? 'ok' : 'warn');

  const t = $('info');
  t.replaceChildren();
  row(t, 'app.isPackaged', String(info.isPackaged), info.isPackaged ? 'ok' : 'warn');
  row(t, 'app.getName() / getVersion()', `${info.name} / ${info.version}`);
  row(t, 'appId (AppUserModelID)', info.appId);
  row(t, "app.getPath('exe')", info.exePath);
  row(t, 'app.getAppPath()', info.appPath);
  row(t, '__dirname (main.js)', info.dirname);
  row(t, 'running inside app.asar?', String(info.insideAsar), info.insideAsar ? 'ok' : 'muted');
  row(t, 'process.resourcesPath', info.resourcesPath);
  row(t, 'extraResources folder', info.extraResources);
  row(t, "app.getPath('userData')", info.userData);
  row(t, 'Electron / Chrome / Node', `${info.versions.electron} / ${info.versions.chrome} / ${info.versions.node}`);
  row(t, 'argv', info.argv.join(' ') || '(none)');
}

document.querySelectorAll('[data-folder]').forEach((btn) =>
  btn.addEventListener('click', () => api.openFolder(btn.dataset.folder)),
);

// ---------- 2. ASAR tests ----------
$('run-asar').addEventListener('click', async () => {
  const tests = await api.asarTests();
  const t = $('asar');
  t.replaceChildren();
  for (const test of tests) {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.textContent = `${test.ok ? '✅' : '❌'} ${test.name}`;
    const td = document.createElement('td');
    const detail = document.createElement('div');
    detail.className = `mono ${test.ok ? 'ok' : 'err'}`;
    detail.textContent = test.detail;
    const why = document.createElement('div');
    why.className = 'muted';
    why.textContent = test.explain;
    td.append(detail, why);
    tr.append(th, td);
    t.append(tr);
  }
});

// ---------- 3. SQLite ----------
$('run-sqlite').addEventListener('click', async () => {
  const r = await api.sqlite();
  $('sqlite').className = `out ${r.ok ? '' : 'err'}`;
  $('sqlite').textContent = r.ok
    ? [
        `SQLite ${r.sqliteVersion}: ${r.total} run(s) recorded in userData\\lab.db`,
        '',
        'Last runs (version, packaged, time):',
        ...r.recent.map((x) => `  ${x.version}  ${x.packaged ? 'packaged' : 'dev     '}  ${x.at}`),
        '',
        'Native file (.node = a DLL):',
        ...r.nativeFiles.flatMap((f) => [
          `  require() path : ${f.requiredAs}`,
          `  real file      : ${f.onDisk}  (exists: ${f.onDiskExists})`,
        ]),
      ].join('\n')
    : `Failed to load the native module:\n${r.error}`;
});

// ---------- 4. Auto-update ----------
const log = (line) => {
  const out = $('up-log');
  out.textContent += `${new Date().toLocaleTimeString()}  ${line}\n`;
  out.scrollTop = out.scrollHeight;
};
const status = (text, cls = 'muted') => {
  $('up-status').textContent = text;
  $('up-status').className = cls;
};

api.update.onEvent((e) => {
  switch (e.type) {
    case 'log':
      log(e.message);
      break;
    case 'checking':
      status('checking…');
      break;
    case 'available':
      status(`version ${e.version} is available`, 'ok');
      $('up-download').disabled = false;
      break;
    case 'not-available':
      status(`up to date (server has ${e.version})`);
      break;
    case 'progress':
      $('up-progress').value = e.percent;
      status(`downloading ${e.percent}%`);
      break;
    case 'downloaded':
      status(`${e.version} downloaded, ready to install`, 'ok');
      $('up-install').disabled = false;
      break;
    case 'error':
      status('error', 'err');
      log(`ERROR: ${e.message}`);
      break;
  }
});

$('up-check').addEventListener('click', () => api.update.check().catch((err) => log(`ERROR: ${err.message}`)));
$('up-download').addEventListener('click', () => {
  $('up-download').disabled = true;
  api.update.download().catch((err) => log(`ERROR: ${err.message}`));
});
$('up-install').addEventListener('click', () => api.update.install());

showInfo();
