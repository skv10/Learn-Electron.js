// =============================================================
// RENDERER for the file viewer. Pure browser code + window.fileApi.
// =============================================================
const $ = (id) => document.getElementById(id);
const editor = $('editor');

let savedContent = ''; // content as last loaded/saved, to detect unsaved changes
const isDirty = () => editor.value !== savedContent;

function setStatus(text, cls = 'muted') {
  $('status').textContent = text;
  $('status').className = cls;
}

// Errors from main arrive as "Error invoking remote method 'file:open': Error: <message>"
const cleanError = (err) => err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function updateDirtyFlag() {
  $('dirty').hidden = !isDirty();
}

function showFile(file) {
  $('empty').hidden = true;
  $('viewer').hidden = false;
  $('file-name').textContent = file.name;
  $('file-path').textContent = file.path;
  $('file-meta').textContent =
    `${formatSize(file.size)} · ${file.content.split('\n').length} lines · modified ${new Date(file.modified).toLocaleString()}`;
  editor.value = file.content;
  savedContent = file.content;
  $('btn-save').disabled = false;
  $('btn-save-as').disabled = false;
  updateDirtyFlag();
  editor.focus();
}

async function openFile() {
  if (isDirty() && !(await window.fileApi.confirmDiscard())) return;
  try {
    setStatus('Choosing file…');
    const file = await window.fileApi.open();
    if (!file) return setStatus('Open cancelled');
    showFile(file);
    setStatus(`Opened ${file.name}`, 'ok');
  } catch (err) {
    // Errors thrown in main.js (too big, binary...) arrive here
    setStatus(cleanError(err), 'err');
  }
}

async function save(asNew = false) {
  try {
    const result = asNew ? await window.fileApi.saveAs(editor.value) : await window.fileApi.save(editor.value);
    if (!result) return setStatus('Save cancelled');
    savedContent = editor.value;
    $('file-name').textContent = result.name;
    $('file-path').textContent = result.path;
    updateDirtyFlag();
    setStatus(`Saved ${result.name} at ${new Date().toLocaleTimeString()}`, 'ok');
  } catch (err) {
    setStatus(cleanError(err), 'err');
  }
}

$('btn-open').addEventListener('click', openFile);
$('btn-save').addEventListener('click', () => save(false));
$('btn-save-as').addEventListener('click', () => save(true));
editor.addEventListener('input', updateDirtyFlag);

// Keyboard shortcuts (Phase 3 shows how to do this with a native Menu instead)
document.addEventListener('keydown', (e) => {
  if (!e.ctrlKey) return;
  const key = e.key.toLowerCase();
  if (key === 'o') { e.preventDefault(); openFile(); }
  if (key === 's' && !$('btn-save').disabled) { e.preventDefault(); save(e.shiftKey); }
});
