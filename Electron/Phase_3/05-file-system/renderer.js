// NOT `const fsApi = window.fsApi`: in a classic script that redeclares the
// global the preload created → "Identifier has already been declared" (Phase 1).
const files = window.fsApi;
const out = '#out';
let current = null; // name of the open note

async function refresh() {
  const notes = await files.list();
  ui.$('#notes').innerHTML = notes
    .map(
      (n) => `<li draggable="true" data-name="${ui.esc(n.name)}" class="${n.name === current ? 'active' : ''}">
        <span>${ui.esc(n.name)}</span>
        <span class="muted">${n.size} B · ${new Date(n.modified).toLocaleTimeString()}</span></li>`,
    )
    .join('');
  if (current && !notes.some((n) => n.name === current)) openNote(null); // deleted elsewhere
}

async function openNote(name) {
  current = name;
  const has = name !== null;
  ui.$('#editing').textContent = has ? name : 'No note selected';
  ui.$('#editor').value = has ? await files.read(name) : '';
  for (const id of ['#editor', '#save', '#reveal', '#delete']) ui.$(id).disabled = !has;
  refresh();
}

ui.$('#notes').addEventListener('click', (e) => {
  const li = e.target.closest('li');
  if (li) openNote(li.dataset.name).catch((err) => ui.log(out, `✖ ${err.message}`));
});

ui.$('#create').addEventListener('click', async () => {
  const name = ui.$('#new-name').value.trim() || 'new-note.md';
  const ok = await ui.run(out, `create ${name}`, () => files.write(name, ''));
  if (ok) {
    ui.$('#new-name').value = '';
    openNote(name);
  }
});

ui.$('#save').addEventListener('click', () => ui.run(out, 'save', () => files.write(current, ui.$('#editor').value)));
ui.$('#reveal').addEventListener('click', () => files.reveal(current));
ui.$('#delete').addEventListener('click', async () => {
  if (await ui.run(out, 'delete', () => files.remove(current))) openNote(null);
});
ui.$('#open-folder').addEventListener('click', () => ui.run(out, 'open folder', () => files.openFolder()));

ui.$('#attack').addEventListener('click', async () => {
  // A compromised renderer trying to read outside the notes folder:
  for (const evil of ['..\\..\\..\\Local State', '../secrets.txt', 'C:\\Windows\\win.ini']) {
    await ui.run(out, `read "${evil}"`, () => files.read(evil));
  }
});

// The folder changed on disk (Notepad, Explorer, or us): reload.
files.onChanged(({ eventType, filename }) => {
  ui.log(out, `📁 fs.watch: ${eventType} ${filename ?? ''}`);
  refresh();
});

// ---------- Drag IN ----------
// Without preventDefault on dragover, the browser's default kicks in:
// dropping a file NAVIGATES to it (blocked by our will-navigate guard).
let dragDepth = 0;
window.addEventListener('dragenter', (e) => {
  if (e.dataTransfer.types.includes('Files')) ui.$('#drop-overlay').hidden = ++dragDepth <= 0;
});
window.addEventListener('dragleave', () => (ui.$('#drop-overlay').hidden = --dragDepth <= 0));
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  dragDepth = 0;
  ui.$('#drop-overlay').hidden = true;
  for (const file of e.dataTransfer.files) {
    const name = await ui.run(out, `import ${file.name}`, () => files.importDropped(file));
    if (name) openNote(name);
  }
});

// ---------- Drag OUT ----------
ui.$('#notes').addEventListener('dragstart', (e) => {
  const li = e.target.closest('li');
  if (!li) return;
  e.preventDefault(); // stop the HTML drag; main starts a NATIVE file drag instead
  files.startDrag(li.dataset.name);
});

// ---------- Paths table ----------
files.paths().then((paths) => {
  ui.$('#paths').innerHTML = Object.entries(paths)
    .map(([k, v]) => `<tr><th class="mono">${ui.esc(k)}</th><td class="mono">${ui.esc(v)}</td></tr>`)
    .join('');
});

refresh();
