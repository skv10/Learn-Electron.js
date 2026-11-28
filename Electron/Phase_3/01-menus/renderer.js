// The page never builds native menus. It reacts to menu clicks (pushed
// from main) and reports state (dirty / recent) so main can update the menu.
const doc = ui.$('#doc');
let items = [
  { id: 1, name: 'Quarterly report', starred: false },
  { id: 2, name: 'Meeting notes', starred: true },
  { id: 3, name: 'Shopping list', starred: false },
];
let nextId = 4;
let dirty = false;

function renderItems() {
  ui.$('#items').innerHTML = items
    .map((it) => `<li data-id="${it.id}" class="${it.starred ? 'starred' : ''}">${ui.esc(it.name)}</li>`)
    .join('');
}

function setDirty(value) {
  if (value === dirty) return; // only tell main when it actually changes
  dirty = value;
  window.menuApi.setDirty(dirty);
  document.title = `${dirty ? '● ' : ''}Exercise 01: Menus`;
}

// ---------- menu → page ----------
window.menuApi.onMenuAction(({ action, ...extra }) => {
  ui.log('#out', `menu:action "${action}"`, Object.keys(extra).length ? extra : '');
  switch (action) {
    case 'new':
      doc.value = '';
      setDirty(false);
      break;
    case 'save':
      // A real app would write the file here (exercise 05). We just pretend.
      setDirty(false);
      ui.log('#out', '(pretend we saved the document)');
      break;
    case 'open-recent':
      doc.value = `Contents of ${extra.name}…`;
      setDirty(false);
      break;
    case 'sidebar':
      ui.$('#sidebar').hidden = !extra.visible;
      document.querySelector('.layout').classList.toggle('no-sidebar', !extra.visible);
      break;
    case 'theme':
      document.body.classList.toggle('light', extra.theme === 'light');
      break;
  }
});

// ---------- page → menu ----------
doc.addEventListener('input', () => setDirty(true));

ui.$('#add-recent').addEventListener('click', () => {
  const name = ui.$('#recent-name').value.trim();
  if (!name) return;
  window.menuApi.addRecent(name);
  ui.log('#out', `added "${name}": open File → Open Recent`);
  ui.$('#recent-name').value = '';
});

// ---------- custom context menu ----------
ui.$('#items').addEventListener('contextmenu', async (e) => {
  const li = e.target.closest('li');
  if (!li) return;
  e.preventDefault();
  const item = items.find((it) => it.id === Number(li.dataset.id));
  // Only plain data crosses IPC (structured clone): never DOM elements.
  const choice = await window.menuApi.showItemMenu({ name: item.name, starred: item.starred });
  ui.log('#out', `context menu on "${item.name}" → ${choice ?? '(dismissed)'}`);

  if (choice === 'rename') {
    // window.prompt() doesn't exist in Electron (it returns null). Real
    // apps use an inline input or their own dialog. We keep it simple.
    item.name = `${item.name} (renamed)`;
  } else if (choice === 'duplicate') {
    items.push({ ...item, id: nextId++, name: `${item.name} copy` });
  } else if (choice === 'star') {
    item.starred = !item.starred;
  } else if (choice === 'delete') {
    items = items.filter((it) => it !== item);
  }
  renderItems();
});

renderItems();
