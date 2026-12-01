// =============================================================
// PHASE 5 CHECKPOINT · E2E tests for Angular Desk (Playwright + node:test)
//
//   npm run e2e         ng build + tsc, then these tests
//   npm run e2e:only    just the tests (after a build)
//
// These test what unit tests CAN'T: the real main process, the real
// preload, real IPC, the native menu, the window title, the tray-close
// behaviour, the log file. Native dialogs are replaced in main, because
// Playwright can only click inside web pages, not native windows.
// =============================================================
import { after, afterEach, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ELECTRON_EXE = createRequire(import.meta.url)('electron');
const RESULTS = path.join(ROOT, 'test-results');

// ---------- helpers ----------
async function launchDesk() {
  if (!fs.existsSync(path.join(ROOT, 'dist-electron', 'main.js'))) throw new Error('Run `npm run build` first (or `npm run e2e`).');
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'desk-e2e-'));
  const app = await electron.launch({
    executablePath: ELECTRON_EXE,
    args: ['.'], // production build from file:// (mode "file")
    cwd: ROOT,
    env: { ...process.env, DESK_USER_DATA: userData },
  });
  const page = await app.firstWindow();
  await page.locator('app-root nav').waitFor(); // Angular has bootstrapped
  return { app, page, userData, logFile: path.join(userData, 'logs', 'main.log') };
}

async function closeDesk(desk) {
  if (!desk) return;
  // A normal quit could be stopped: ✕ hides to the tray, and unsaved
  // changes open a question. app.exit() skips both: no events, no dialogs.
  await desk.app
    .evaluate(({ app }) => {
      app.exit(0);
    })
    .catch(() => {});
  await desk.app.close().catch(() => {});
  if (!process.env.E2E_KEEP_DATA) fs.rmSync(desk.userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

/** Click a NATIVE menu item, e.g. clickMenu(desk, 'File', 'Save'). Runs in main. */
function clickMenu(desk, ...labels) {
  return desk.app.evaluate(({ Menu }, labels) => {
    let items = Menu.getApplicationMenu().items;
    let item;
    for (const label of labels) {
      item = items.find((i) => i.label.replace('&', '') === label);
      if (!item) throw new Error(`No menu item "${label}" (have: ${items.map((i) => i.label).join(', ')})`);
      items = item.submenu?.items ?? [];
    }
    item.click(); // runs the item's click handler, as if the user chose it
  }, labels);
}

/** The BrowserWindow, seen from main. */
const windowState = (desk) =>
  desk.app.evaluate(({ BrowserWindow, Menu }) => {
    const win = BrowserWindow.getAllWindows()[0];
    return {
      title: win.getTitle(),
      visible: win.isVisible(),
      saveEnabled: Menu.getApplicationMenu().getMenuItemById('save').enabled,
    };
  });

/** Make the next Save dialog "choose" filePath (or cancel, with null). */
const stubSaveDialog = (desk, filePath) =>
  desk.app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => (filePath ? { canceled: false, filePath } : { canceled: true });
  }, filePath);

async function waitFor(fn, message, timeout = 10_000) {
  const end = Date.now() + timeout;
  for (;;) {
    const value = await fn();
    if (value) return value;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${message}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}
const logContains = (desk, text) =>
  waitFor(() => fs.existsSync(desk.logFile) && fs.readFileSync(desk.logFile, 'utf-8').includes(text), `"${text}" in main.log`);

// ---------- the tests ----------
describe('Angular Desk', () => {
  let desk;
  before(async () => {
    desk = await launchDesk();
  });
  after(() => closeDesk(desk));
  afterEach((t) =>
    desk.page.screenshot({ path: path.join(RESULTS, `${t.name.replace(/[^\w-]+/g, '_').slice(0, 70)}.png`) }).catch(() => {}),
  );

  test('starts from the production build, with the preload API and the logger', async () => {
    const page = await desk.page.evaluate(() => ({
      url: location.href,
      electronAPI: typeof window.electronAPI,
      electronLog: typeof window.__electronLog,
      require: typeof window.require,
    }));
    assert.match(page.url, /^file:\/\/.*dist\/phase-5-checkpoint\/browser\/index\.html/);
    assert.deepEqual({ ...page, url: undefined }, { url: undefined, electronAPI: 'object', electronLog: 'object', require: 'undefined' });
    assert.match(await desk.page.locator('.badge').textContent(), /Running in Electron/);
  });

  test('the native Go menu navigates the Angular router', async () => {
    await clickMenu(desk, 'Go', 'Checkpoint: Editor');
    await desk.page.locator('textarea.editor').waitFor();
    assert.match(desk.page.url(), /#\/editor$/); // hash routing under file://
  });

  test('typing marks the document dirty: page, window title and File → Save', async () => {
    assert.equal((await windowState(desk)).saveEnabled, false);
    await desk.page.locator('textarea.editor').fill('Hello from Playwright');
    await desk.page.getByText('● unsaved changes').waitFor();
    // main hears about it over IPC ('doc:state') and updates menu + title
    const state = await waitFor(async () => {
      const s = await windowState(desk);
      return s.title.startsWith('●') ? s : null;
    }, 'the ● in the window title');
    assert.equal(state.saveEnabled, true);
    assert.match(state.title, /^● Untitled · .* \[file\]$/);
  });

  test('File → Save writes the file chosen in the (stubbed) dialog', async () => {
    const target = path.join(desk.userData, 'notes.txt');
    await stubSaveDialog(desk, target);
    await clickMenu(desk, 'File', 'Save');

    // exact: getByText() otherwise matches substrings, case-insensitively, and
    // would also find the status line "✔ Saved 21 bytes to …" (strict mode error).
    await desk.page.getByText('✔ saved', { exact: true }).waitFor();
    assert.equal(fs.readFileSync(target, 'utf-8'), 'Hello from Playwright');
    const state = await waitFor(async () => {
      const s = await windowState(desk);
      return s.title.startsWith('notes.txt') ? s : null;
    }, 'the saved title');
    assert.equal(state.saveEnabled, false);
    await logContains(desk, `saved 21 bytes to ${target}`);
  });

  test('the second Save goes to the same file, without a dialog', async () => {
    // If main asked again, this stub would throw and the test would fail.
    await desk.app.evaluate(({ dialog }) => {
      dialog.showSaveDialog = async () => {
        throw new Error('the dialog should not open on the second save');
      };
    });
    await desk.page.locator('textarea.editor').fill('Second version');
    await desk.page.getByRole('button', { name: 'Save', exact: true }).click();
    await desk.page.getByText('✔ saved', { exact: true }).waitFor();
    assert.equal(fs.readFileSync(path.join(desk.userData, 'notes.txt'), 'utf-8'), 'Second version');
  });

  test('Save As → Cancel keeps the document as it was', async () => {
    await stubSaveDialog(desk, null);
    await desk.page.locator('textarea.editor').fill('not saved');
    await clickMenu(desk, 'File', 'Save As…');
    await desk.page.getByText('Save cancelled').waitFor();
    await desk.page.getByText('● unsaved changes').waitFor();
  });

  test('an Angular error ends up in main.log (LoggingErrorHandler)', async () => {
    await desk.page.getByTestId('throw').click();
    await logContains(desk, '(angular) uncaught error');
    assert.match(fs.readFileSync(desk.logFile, 'utf-8'), /Test error from the editor \(Phase 5\)/);
  });

  test('closing the window hides it to the tray; the app keeps running', async () => {
    await desk.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
    await waitFor(async () => !(await windowState(desk)).visible, 'the window to hide');
    await desk.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].show());
    assert.equal((await windowState(desk)).visible, true);
  });

  test('quitting with unsaved changes asks first, and Cancel keeps the app open', async () => {
    // The document is still dirty from the "Cancel" test above.
    const asked = await desk.app.evaluate(({ app, dialog }) => {
      globalThis.__asked = [];
      dialog.showMessageBox = async (_win, options) => {
        globalThis.__asked.push(options.message);
        return { response: 1 }; // "Cancel"
      };
      app.quit();
      return new Promise((resolve) => setTimeout(() => resolve(globalThis.__asked), 500));
    });
    assert.deepEqual(asked, ['Discard changes to "notes.txt"?']);
    assert.equal((await windowState(desk)).visible, true); // still here
  });

  test('a renderer crash is logged and the page is reloaded', async () => {
    await desk.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer());
    await logContains(desk, 'renderer gone');
    // The Playwright page died with the renderer, so ask main about the NEW page.
    await waitFor(
      () =>
        desk.app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0]
            .webContents.executeJavaScript("!!document.querySelector('app-root nav')")
            .catch(() => false),
        ),
      'Angular to come back after the reload',
      15_000,
    );
  });
});
