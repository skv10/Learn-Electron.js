const { settings, tasks } = window.storageApi;
const out = '#out';

// =============================================================
// 1. Settings
// =============================================================
function applySettings(values) {
  ui.$('#s-theme').value = values.theme;
  ui.$('#s-fontSize').value = values.fontSize;
  ui.$('#s-username').value = values.username;
  ui.$('#s-autoSave').checked = values.autoSave;
  ui.$('#s-launchCount').textContent = values.launchCount;

  const dark = values.theme === 'dark' || (values.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.body.classList.toggle('light', !dark);
  document.body.style.fontSize = `${values.fontSize}px`;
}

settings.get().then(({ values, file }) => {
  applySettings(values);
  ui.$('#s-file').textContent = file;
});
// Every change comes back through this push, so the UI always shows what's
// really stored (even if the schema rejected the value).
settings.onChanged(applySettings);

async function save(key, value) {
  try {
    const stored = await settings.set(key, value);
    ui.log(out, `✔ setting ${key} = ${JSON.stringify(stored)}`);
  } catch (err) {
    ui.log(out, `✖ setting ${key}: ${err.message.replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, '')}`);
    settings.get().then(({ values }) => applySettings(values)); // undo the field
  }
}

ui.$('#s-theme').addEventListener('change', (e) => save('theme', e.target.value));
ui.$('#s-fontSize').addEventListener('change', (e) => save('fontSize', Number(e.target.value)));
ui.$('#s-username').addEventListener('change', (e) => save('username', e.target.value));
ui.$('#s-autoSave').addEventListener('change', (e) => save('autoSave', e.target.checked));
ui.$('#s-reset').addEventListener('click', () => ui.run(out, 'reset settings', () => settings.reset()));
ui.$('#s-open').addEventListener('click', () => settings.openFile());

// =============================================================
// 2. Tasks
// =============================================================
async function refreshTasks() {
  const { rows, stats, file, version } = await tasks.list(ui.$('#t-search').value);
  ui.$('#t-list').innerHTML = rows
    .map(
      (t) => `<li data-id="${t.id}" class="${t.done ? 'done' : ''}">
        <input type="checkbox" ${t.done ? 'checked' : ''} data-act="toggle" />
        <span class="p${t.priority}">P${t.priority}</span>
        <span class="title grow">${ui.esc(t.title)}</span>
        <button class="secondary" data-act="delete">✕</button></li>`,
    )
    .join('') || '<li class="muted">No tasks</li>';
  ui.$('#t-stats').textContent = `${stats.done ?? 0} / ${stats.total} done${rows.length === 200 ? ' (showing 200)' : ''}`;
  ui.$('#t-file').textContent = `${file} · schema v${version}`;
}

ui.$('#t-add').addEventListener('click', async () => {
  const title = ui.$('#t-title').value;
  const id = await ui.run(out, 'add task', () => tasks.add(title, Number(ui.$('#t-priority').value)));
  if (id) {
    ui.$('#t-title').value = '';
    refreshTasks();
  }
});
ui.$('#t-title').addEventListener('keydown', (e) => e.key === 'Enter' && ui.$('#t-add').click());

let searchTimer;
ui.$('#t-search').addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(refreshTasks, 150);
});

ui.$('#t-list').addEventListener('click', async (e) => {
  const act = e.target.dataset.act;
  const id = e.target.closest('li')?.dataset.id;
  if (!act || !id) return;
  if (act === 'toggle') await tasks.toggle(id);
  if (act === 'delete') await tasks.remove(id);
  refreshTasks();
});

for (const [btn, useTx] of [['#t-bulk-no', false], ['#t-bulk-yes', true]]) {
  ui.$(btn).addEventListener('click', async () => {
    await ui.run(out, 'bulk insert', () => tasks.bulk(useTx));
    refreshTasks();
  });
}
ui.$('#t-clear').addEventListener('click', async () => {
  await ui.run(out, 'deleted rows', () => tasks.clear());
  refreshTasks();
});

refreshTasks();

// =============================================================
// 3. localStorage, for comparison
// =============================================================
const showCount = () => (ui.$('#ls-count').textContent = localStorage.getItem('counter') ?? '0');
ui.$('#ls-inc').addEventListener('click', () => {
  localStorage.setItem('counter', String(Number(localStorage.getItem('counter') ?? 0) + 1)); // strings only
  showCount();
});
showCount();
ui.$('#where').addEventListener('click', () => ui.run(out, 'storage locations', () => window.storageApi.where()));
