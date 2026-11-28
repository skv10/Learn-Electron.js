// =============================================================
// EXERCISE 06: LOCAL STORAGE (settings + an offline database)
// Run: npm run storage
//
// You learn:
//   1. electron-store for SETTINGS: a JSON file in userData, with
//      defaults, a schema (validation) and change events
//   2. SQLite (better-sqlite3) for DATA: tables, prepared statements,
//      transactions, and schema migrations with PRAGMA user_version
//   3. Why both live in MAIN, and how the page reaches them (IPC)
//   4. How that compares with the renderer's localStorage
//
// Rule of thumb:
//   a few settings, < ~100 KB        → electron-store
//   records you search/filter/sort   → SQLite
//   cache of server responses        → SQLite (or IndexedDB in the page)
// =============================================================
const { app, ipcMain, shell } = require('electron');
const path = require('path');
const Database = require('better-sqlite3');
const { createSecureWindow, assertTrusted } = require('../shared/window');

let mainWindow;
let store; // electron-store instance (created after its ESM import)
let db; // better-sqlite3 connection

// =============================================================
// 1. SETTINGS with electron-store
// =============================================================
// electron-store v9+ is an ES module. From a CommonJS main.js you load it
// with a dynamic import(). (An ESM main.mjs could `import Store from ...`.)
async function createStore() {
  const { default: Store } = await import('electron-store');
  return new Store({
    name: 'settings', // → userData/settings.json
    // JSON Schema: a wrong type throws instead of silently corrupting the file.
    schema: {
      theme: { type: 'string', enum: ['dark', 'light', 'system'], default: 'dark' },
      fontSize: { type: 'number', minimum: 10, maximum: 24, default: 14 },
      username: { type: 'string', maxLength: 40, default: '' },
      autoSave: { type: 'boolean', default: true },
      launchCount: { type: 'number', default: 0 },
    },
    clearInvalidConfig: true, // a hand-broken settings.json resets instead of crashing
  });
}

ipcMain.handle('settings:get', (event) => {
  assertTrusted(event);
  return { values: store.store, file: store.path };
});

ipcMain.handle('settings:set', (event, key, value) => {
  assertTrusted(event);
  // Allowlist the keys the PAGE may change (launchCount is main-only).
  if (!['theme', 'fontSize', 'username', 'autoSave'].includes(key)) throw new Error(`Setting "${key}" can't be changed from the page`);
  store.set(key, value); // throws if the schema rejects the value
  return store.get(key);
});

ipcMain.handle('settings:reset', (event) => {
  assertTrusted(event);
  store.clear(); // back to the schema defaults
  return store.store;
});

ipcMain.handle('settings:open-file', (event) => {
  assertTrusted(event);
  return shell.openPath(store.path);
});

// =============================================================
// 2. DATA with SQLite (better-sqlite3)
// =============================================================
// Migrations: each entry upgrades the schema by ONE version. PRAGMA
// user_version (an integer stored inside the .db file) remembers how far
// this database got. New users run all of them; old users only the new ones.
const MIGRATIONS = [
  // v1: the first release
  `CREATE TABLE tasks (
     id         INTEGER PRIMARY KEY AUTOINCREMENT,
     title      TEXT    NOT NULL,
     done       INTEGER NOT NULL DEFAULT 0,
     created_at TEXT    NOT NULL DEFAULT (datetime('now'))
   );`,
  // v2: a later release added priorities. Existing rows get the default.
  `ALTER TABLE tasks ADD COLUMN priority INTEGER NOT NULL DEFAULT 2;
   CREATE INDEX idx_tasks_done ON tasks(done);`,
];

function openDatabase() {
  const file = path.join(app.getPath('userData'), 'phase3.db');
  const conn = new Database(file);
  conn.pragma('journal_mode = WAL'); // faster writes, readers don't block writers
  conn.pragma('foreign_keys = ON'); // off by default in SQLite!

  const from = conn.pragma('user_version', { simple: true });
  for (let v = from; v < MIGRATIONS.length; v++) {
    // Each migration in a transaction: it fully applies, or not at all.
    conn.transaction(() => {
      conn.exec(MIGRATIONS[v]);
      conn.pragma(`user_version = ${v + 1}`);
    })();
    console.log(`[main] database migrated to v${v + 1}`);
  }
  console.log(`[main] database ${file} at v${conn.pragma('user_version', { simple: true })}`);
  return conn;
}

// PREPARED STATEMENTS: SQL is compiled once, values are passed separately.
// The `?` / `@name` placeholders make SQL injection impossible.
// NEVER build SQL with `... WHERE title = '${userInput}'`.
let q;
function prepareQueries() {
  q = {
    list: db.prepare(`SELECT id, title, done, priority, created_at FROM tasks
                      WHERE title LIKE @search ORDER BY done, priority, id DESC LIMIT 200`),
    count: db.prepare(`SELECT COUNT(*) AS total, SUM(done) AS done FROM tasks`),
    insert: db.prepare(`INSERT INTO tasks (title, priority) VALUES (@title, @priority)`),
    toggle: db.prepare(`UPDATE tasks SET done = 1 - done WHERE id = ?`),
    remove: db.prepare(`DELETE FROM tasks WHERE id = ?`),
    clear: db.prepare(`DELETE FROM tasks`),
  };
}

function validTitle(title) {
  if (typeof title !== 'string' || !title.trim() || title.length > 200) throw new Error('Title must be 1-200 characters');
  return title.trim();
}

ipcMain.handle('tasks:list', (event, search = '') => {
  assertTrusted(event);
  return {
    rows: q.list.all({ search: `%${String(search).slice(0, 100)}%` }),
    stats: q.count.get(),
    file: db.name,
    version: db.pragma('user_version', { simple: true }),
  };
});

ipcMain.handle('tasks:add', (event, title, priority) => {
  assertTrusted(event);
  const p = [1, 2, 3].includes(priority) ? priority : 2;
  return q.insert.run({ title: validTitle(title), priority: p }).lastInsertRowid;
});

ipcMain.handle('tasks:toggle', (event, id) => {
  assertTrusted(event);
  return q.toggle.run(Number(id)).changes;
});

ipcMain.handle('tasks:delete', (event, id) => {
  assertTrusted(event);
  return q.remove.run(Number(id)).changes;
});

ipcMain.handle('tasks:clear', (event) => {
  assertTrusted(event);
  return q.clear.run().changes;
});

// TRANSACTIONS: 2,000 inserts, with and without one. Watch the difference.
ipcMain.handle('tasks:bulk', (event, useTransaction) => {
  assertTrusted(event);
  const N = 2000;
  const insertMany = (count) => {
    for (let i = 0; i < count; i++) q.insert.run({ title: `Bulk task ${i + 1}`, priority: 3 });
  };
  const t0 = performance.now();
  if (useTransaction) {
    db.transaction(insertMany)(N); // ONE commit to disk
  } else {
    insertMany(N); // N commits to disk, each waits for the disk
  }
  const ms = Math.round(performance.now() - t0);
  // better-sqlite3 is SYNCHRONOUS: while this runs, main is blocked
  // (no IPC, no window repaint). Keep each query short, or move heavy work
  // to a worker thread / utilityProcess (Phase 5/6).
  return `${N} inserts ${useTransaction ? 'IN one transaction' : 'WITHOUT a transaction'}: ${ms} ms`;
});

// Lesson 4: just point out where Chromium keeps localStorage.
ipcMain.handle('storage:where', (event) => {
  assertTrusted(event);
  return {
    settingsJson: store.path,
    sqliteDb: db.name,
    localStorageFolder: path.join(app.getPath('sessionData'), 'Local Storage'),
  };
});

// =============================================================
// LIFECYCLE
// =============================================================
app.whenReady().then(async () => {
  store = await createStore();
  store.set('launchCount', store.get('launchCount') + 1); // proves persistence

  db = openDatabase();
  prepareQueries();

  // Push setting changes to the page, whoever made them (page, main, or a
  // hand edit of settings.json picked up by electron-store's file watcher).
  store.onDidAnyChange((values) => mainWindow?.webContents.send('settings:changed', values));

  mainWindow = createSecureWindow(__dirname, { title: 'Exercise 06: Storage', width: 1100, height: 860 });
});

// Close the database cleanly (checkpoints the WAL file into the .db).
app.on('will-quit', () => db?.close());

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// 🧪 TRY IT
// 1. Restart the exercise a few times: launchCount goes up. Then click
//    "Open settings.json", set "fontSize": 99, save, and restart. What does
//    clearInvalidConfig do? Try it with clearInvalidConfig: false.
// 2. Add MIGRATION v3: `ALTER TABLE tasks ADD COLUMN due_date TEXT;`. Restart:
//    the terminal shows "migrated to v3", your old tasks are still there.
//    NEVER edit an old migration: users already ran it.
// 3. Search for:  %' OR 1=1 --   Nothing breaks. Why? (prepared statements)
// 4. Run "2,000 WITHOUT a transaction" and try to drag the window while it
//    runs. Then WITH. Which one froze the app?
// 5. Open the DB with "DB Browser for SQLite" (free) while the app runs.
//    Notice phase3.db-wal and phase3.db-shm next to it: that's WAL mode.
