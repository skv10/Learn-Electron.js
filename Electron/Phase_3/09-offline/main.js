// =============================================================
// EXERCISE 09: OFFLINE SUPPORT
// Run: npm run offline
//
// The plan says: "if the app depends on a backend, decide what happens
// when there's no connection". This exercise is one complete answer:
//
//   READS  → show the last good data from a local CACHE, marked as stale
//   WRITES → go into a local OUTBOX first, sent when the server is back
//   RETRY  → exponential backoff (1 s, 2 s, 4 s… max 30 s), plus "retry now"
//   SAFETY → each write has an id (idempotency key), so sending it twice
//            (timeout, then retry) never creates a duplicate on the server
//
// A small fake backend runs inside this exercise (127.0.0.1, random port).
// You can switch it UP, DOWN (connection refused) or SLOW (3 s delay).
//
// You also learn the difference between three "online" signals:
//   navigator.onLine (page) / net.isOnline() (main) / "can I reach MY server"
// Only the last one really matters, and only an actual request tells you.
// =============================================================
const { app, ipcMain, net } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createSecureWindow, assertTrusted } = require('../shared/window');

let mainWindow;
const push = (channel, payload) => mainWindow?.webContents.send(channel, payload);

// =============================================================
// FAKE BACKEND (pretend this is your company's REST API)
// =============================================================
const server = {
  mode: 'up', // 'up' | 'down' | 'slow'
  port: 0,
  notes: [{ id: 'srv-1', text: 'Note that already existed on the server', createdAt: new Date().toISOString() }],
  seenKeys: new Set(), // idempotency keys we've already processed
  http: null,
};

async function handleRequest(req, res) {
  res.setHeader('Content-Type', 'application/json');
  // In SLOW mode the server does its work at normal speed, but the ANSWER
  // takes 3 s. The client gives up after 2 s, so it never hears "OK" even
  // though the note WAS saved. Exactly the case idempotency keys are for.
  const answer = async (status, body) => {
    if (server.mode === 'slow') await new Promise((r) => setTimeout(r, 3000));
    if (res.destroyed) return; // client already hung up
    res.statusCode = status;
    res.end(JSON.stringify(body));
  };

  if (req.method === 'GET' && req.url === '/notes') return answer(200, server.notes);

  if (req.method === 'POST' && req.url === '/notes') {
    let body = '';
    for await (const chunk of req) body += chunk;
    const key = req.headers['idempotency-key'];
    // Already processed this exact write? Answer OK again, don't add it twice.
    if (key && server.seenKeys.has(key)) {
      console.log(`[server] duplicate ${key.slice(0, 8)} ignored (idempotency key)`);
      return answer(200, { duplicate: true });
    }
    const { text } = JSON.parse(body || '{}');
    const note = { id: `srv-${server.notes.length + 1}`, text, createdAt: new Date().toISOString() };
    server.notes.push(note);
    if (key) server.seenKeys.add(key);
    console.log(`[server] saved "${text}"`);
    return answer(201, note);
  }
  return answer(404, {});
}

function startServer(port = 0) {
  return new Promise((resolve) => {
    server.http = http.createServer((req, res) => {
      handleRequest(req, res).catch((err) => {
        // e.g. the client gave up (timeout) and closed the connection
        console.log(`[server] request failed: ${err.message}`);
        if (!res.headersSent && !res.destroyed) {
          res.statusCode = 500;
          res.end('{}');
        }
      });
    });
    server.http.listen(port, '127.0.0.1', () => {
      server.port = server.http.address().port;
      resolve();
    });
  });
}

async function setServerMode(mode) {
  if (mode === server.mode) return;
  if (mode === 'down') {
    // Really stop listening → the client gets ECONNREFUSED, like a dead server.
    server.http.closeAllConnections();
    await new Promise((r) => server.http.close(r));
  } else if (server.mode === 'down') {
    await startServer(server.port); // same port as before
  }
  server.mode = mode;
  console.log(`[server] ${mode}`);
  if (mode !== 'down') scheduleSync(0); // a real app would notice on its next retry; we nudge it
}

// =============================================================
// CLIENT SIDE: cache + outbox, persisted in userData
// =============================================================
const CACHE_FILE = path.join(app.getPath('userData'), 'offline-cache.json');
const OUTBOX_FILE = path.join(app.getPath('userData'), 'offline-outbox.json');

const readJson = (file, fallback) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return fallback;
  }
};
const writeJson = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2));

let cache = readJson(CACHE_FILE, { notes: [], fetchedAt: null });
let outbox = readJson(OUTBOX_FILE, []); // survives a restart: nothing typed offline is lost

const sync = {
  reachable: null, // last known: can we reach OUR server?
  lastError: null,
  attempt: 0,
  timer: null,
  nextRetryAt: null,
  running: false,
};

/** fetch with a timeout. A hanging request is the worst kind of offline. */
async function api(method, url, body, headers = {}) {
  const res = await net.fetch(`http://127.0.0.1:${server.port}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(2000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function describeError(err) {
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return 'timeout (server too slow)';
  if (/ERR_CONNECTION_REFUSED|ECONNREFUSED/.test(String(err.message))) return 'connection refused (server down)';
  return err.message;
}

function status() {
  return {
    reachable: sync.reachable,
    lastError: sync.lastError,
    pending: outbox.length,
    outbox,
    attempt: sync.attempt,
    nextRetryInMs: sync.nextRetryAt ? Math.max(0, sync.nextRetryAt - Date.now()) : null,
    netIsOnline: net.isOnline(), // the OS's opinion: "is there ANY network?"
    serverMode: server.mode,
    cacheFetchedAt: cache.fetchedAt,
  };
}
const pushStatus = () => push('sync:status', status());

/** Send everything in the outbox, oldest first. Stop at the first failure. */
async function flushOutbox() {
  if (sync.running) return;
  sync.running = true;
  sync.timer = null; // the timer that called us has fired
  sync.nextRetryAt = null;
  try {
    while (outbox.length > 0) {
      const item = outbox[0];
      await api('POST', '/notes', { text: item.text }, { 'Idempotency-Key': item.id });
      outbox.shift(); // only remove AFTER the server confirmed
      writeJson(OUTBOX_FILE, outbox);
      console.log(`[client] synced ${item.id}`);
    }
    // Then refresh the cache from the server (the source of truth).
    const notes = await api('GET', '/notes');
    cache = { notes, fetchedAt: new Date().toISOString() };
    writeJson(CACHE_FILE, cache);
    sync.reachable = true;
    sync.lastError = null;
    sync.attempt = 0;
    sync.nextRetryAt = null;
    push('notes:updated', null);
  } catch (err) {
    sync.reachable = false;
    sync.lastError = describeError(err);
    sync.attempt++;
    // Exponential backoff: don't hammer a server that's already struggling.
    const delay = Math.min(30_000, 1000 * 2 ** (sync.attempt - 1));
    console.log(`[client] sync failed (${sync.lastError}); retry #${sync.attempt} in ${delay} ms`);
    scheduleSync(delay);
  } finally {
    sync.running = false;
    pushStatus();
  }
}

function scheduleSync(delayMs) {
  clearTimeout(sync.timer);
  sync.nextRetryAt = Date.now() + delayMs;
  sync.timer = setTimeout(flushOutbox, delayMs);
  pushStatus();
}

// =============================================================
// IPC
// =============================================================
ipcMain.handle('notes:list', async (event) => {
  assertTrusted(event);
  // Reads go to the server first; if that fails, fall back to the cache.
  try {
    const notes = await api('GET', '/notes');
    cache = { notes, fetchedAt: new Date().toISOString() };
    writeJson(CACHE_FILE, cache);
    sync.reachable = true;
    sync.lastError = null;
    if (outbox.length) scheduleSync(0);
    return { source: 'server', notes, pending: outbox, fetchedAt: cache.fetchedAt };
  } catch (err) {
    sync.reachable = false;
    sync.lastError = describeError(err);
    if (!sync.timer) scheduleSync(1000);
    return { source: 'cache', notes: cache.notes, pending: outbox, fetchedAt: cache.fetchedAt, error: sync.lastError };
  } finally {
    pushStatus();
  }
});

ipcMain.handle('notes:add', (event, text) => {
  assertTrusted(event);
  if (typeof text !== 'string' || !text.trim() || text.length > 200) throw new Error('1-200 characters');
  // Optimistic: store locally and return at once. The UI never waits for
  // the network, whether online or not.
  const item = { id: crypto.randomUUID(), text: text.trim(), createdAt: new Date().toISOString() };
  outbox.push(item);
  writeJson(OUTBOX_FILE, outbox);
  scheduleSync(0); // try right away
  return item;
});

ipcMain.handle('sync:now', (event) => {
  assertTrusted(event);
  sync.attempt = 0;
  scheduleSync(0);
});

ipcMain.handle('sync:status', (event) => {
  assertTrusted(event);
  return status();
});

ipcMain.handle('server:mode', async (event, mode) => {
  assertTrusted(event);
  if (!['up', 'down', 'slow'].includes(mode)) throw new Error(`Unknown mode ${mode}`);
  await setServerMode(mode);
  pushStatus();
  return mode;
});

ipcMain.handle('client:reset', (event) => {
  assertTrusted(event);
  outbox = [];
  cache = { notes: [], fetchedAt: null };
  writeJson(OUTBOX_FILE, outbox);
  writeJson(CACHE_FILE, cache);
  pushStatus();
  return 'cache and outbox cleared';
});

// =============================================================
// LIFECYCLE
// =============================================================
app.whenReady().then(async () => {
  await startServer();
  console.log(`[server] fake backend on http://127.0.0.1:${server.port}`);
  mainWindow = createSecureWindow(__dirname, { title: 'Exercise 09: Offline', width: 1100, height: 880 });
  mainWindow.webContents.once('did-finish-load', () => scheduleSync(0));
  setInterval(pushStatus, 1000); // keeps the "next retry in…" countdown fresh
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// 🧪 TRY IT
// 1. Server DOWN, add 3 notes, QUIT the app, start it again. The notes are
//    still in the outbox (it's a file). Server UP: they sync.
// 2. Server SLOW (3 s) and the client timeout is 2 s. Add a note: the client
//    times out and retries, but the server DID save it. Thanks to the
//    Idempotency-Key, the retry doesn't create a duplicate. Comment out the
//    seenKeys check in the server and try again.
// 3. Turn off Wi-Fi: navigator.onLine and net.isOnline() turn false. Turn
//    Wi-Fi back on but keep the server DOWN: they say "online", yet you can't
//    sync. That's why they're only hints.
// 4. Conflicts: two devices edit the same note offline. Who wins? Options:
//    last-write-wins (simple, loses data), server-wins, or ask the user.
//    Write down which one your project needs: it's a product decision.
// 5. Ask your team: which features MUST work offline? Login? Read-only
//    browsing? Writing? The answer decides how much of this you build.
