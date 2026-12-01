// =============================================================
// E2E tests for the Bug Lab (lesson 04)
//
//   npm run test:e2e
//
// Runner: Node's built-in `node:test` + `node:assert`. Driver: playwright-core.
// (@playwright/test would add a nicer runner, HTML reports and a trace
//  viewer; the Electron API, `_electron.launch()`, is exactly the same.)
//
// Tests for the 4 planted bugs are marked `todo`: they run and you see
// them fail, but they don't fail the run. Fix a bug → its test passes →
// remove the `todo` so it guards against the bug coming back.
// =============================================================
import { after, afterEach, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { closeBugLab, findDumps, launchBugLab, screenshot, waitForLog, waitUntil } from './helpers.mjs';

describe('Bug Lab', () => {
  /** @type {Awaited<ReturnType<typeof launchBugLab>>} */
  let lab;

  // One app for the whole describe block: starting Electron takes ~1 s.
  before(async () => {
    lab = await launchBugLab();
  });
  after(() => closeBugLab(lab));
  afterEach((t) => screenshot(lab.page, t.name)); // test-results/<test name>.png

  // ---------- Basics: renderer AND main ----------
  test('the window opens with the page and the app title', async () => {
    assert.equal(await lab.page.title(), 'Bug Lab'); // <title> of index.html (renderer)

    // electronApp.evaluate runs a function IN THE MAIN PROCESS. Its first
    // argument is the electron module, so { app, BrowserWindow, dialog, … }.
    const fromMain = await lab.electronApp.evaluate(({ app, BrowserWindow }) => ({
      name: app.getName(),
      packaged: app.isPackaged,
      windowTitle: BrowserWindow.getAllWindows()[0].getTitle(),
    }));
    // main.js sets title: 'Bug Lab 1.0.0', yet the window says 'Bug Lab'. The
    // page's <title> REPLACES the BrowserWindow title as soon as it loads
    // (unless main calls preventDefault() on 'page-title-updated', as the
    // Angular checkpoint does). Found by this very test.
    assert.deepEqual(fromMain, { name: 'Bug Lab', packaged: false, windowTitle: 'Bug Lab' });
  });

  test('the page is sandboxed: no Node.js in the renderer', async () => {
    const globals = await lab.page.evaluate(() => ({
      require: typeof window.require,
      process: typeof window.process,
      bugLab: typeof window.bugLab,
      electronLog: typeof window.__electronLog,
    }));
    assert.deepEqual(globals, { require: 'undefined', process: 'undefined', bugLab: 'object', electronLog: 'object' });
  });

  // ---------- The 4 planted bugs ----------
  test('BUG 1: counts words separated by several spaces and newlines', { todo: 'fix BUG 1 (lesson 01)' }, async () => {
    await lab.page.fill('#text', '  one  two\nthree ');
    await lab.page.click('#count');
    // Locators wait and retry until the text matches (or time out).
    await lab.page.locator('#countResult', { hasText: 'words' }).waitFor();
    assert.match(await lab.page.textContent('#countResult'), /^3 words · 2 lines · 17 chars$/);
  });

  test('BUG 2: measures more than 0 bytes in the bug-lab folder', { todo: 'fix BUG 2 (lesson 01)' }, async () => {
    await lab.page.click('#measure');
    const text = await waitUntil(async () => {
      const t = await lab.page.textContent('#measureResult');
      return t.includes('files') ? t : null;
    });
    const [files] = text.match(/\d+/);
    assert.ok(Number(files) >= 6, `expected at least 6 files, got: ${text}`);
  });

  test('BUG 3: the clock goes up by 1 per tick after Stop + Start', { todo: 'fix BUG 3 (lesson 02)' }, async () => {
    await lab.page.click('#clockStart');
    await lab.page.click('#clockStop');
    await lab.page.click('#clockStart'); // the second start is where it goes wrong
    const ticks = async () => Number(await lab.page.textContent('#ticks'));
    const start = await ticks();
    await new Promise((r) => setTimeout(r, 2_100)); // ≈ 4 ticks of 500 ms
    const gained = (await ticks()) - start;
    await lab.page.click('#clockStop');
    assert.ok(gained >= 3 && gained <= 5, `expected about 4 ticks in 2.1 s, got ${gained}`);
  });

  test('BUG 4: the header shows the app info', { todo: 'fix BUG 4 (lesson 02)' }, async () => {
    await lab.page.locator('#info', { hasText: 'Electron 45' }).waitFor({ timeout: 3_000 });
  });

  // ---------- Native dialogs: replace them in MAIN ----------
  test('Export report writes the file chosen in the (stubbed) save dialog', async () => {
    const target = path.join(lab.userData, 'report.json');

    // A real dialog would block the test forever, and Playwright can't click
    // native windows. So we replace the function main calls. evaluate()
    // passes the 2nd argument through: it must be JSON-serialisable.
    await lab.electronApp.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath });
    }, target);

    await lab.page.fill('#text', 'hello e2e');
    await lab.page.click('#export');
    await lab.page.locator('#exportResult', { hasText: 'saved to' }).waitFor();

    const report = JSON.parse(fs.readFileSync(target, 'utf-8'));
    assert.equal(report.text, 'hello e2e');
    assert.equal(report.stats.chars, 9);
  });

  test('Export report: Cancel in the dialog writes nothing', async () => {
    await lab.electronApp.evaluate(({ dialog }) => {
      dialog.showSaveDialog = async () => ({ canceled: true, filePath: '' });
    });
    await lab.page.click('#export');
    await lab.page.locator('#exportResult', { hasText: 'cancelled' }).waitFor();
  });

  // ---------- Logging (lesson 05): check the log FILE ----------
  test('log calls in the page end up in main.log', async () => {
    await lab.page.click('#logInfo');
    const content = await waitForLog(lab.logFile, 'page: info button clicked');
    assert.match(content, /\[info\]\s+page: info button clicked/);
  });

  test('an uncaught error in the page is logged', async () => {
    await lab.page.click('#throwRenderer');
    const content = await waitForLog(lab.logFile, 'page: uncaught error');
    assert.match(content, /SyntaxError/);
  });

  test('an uncaught exception in main is logged, and the app keeps running', async () => {
    await lab.page.click('#throwMain');
    await waitForLog(lab.logFile, 'Bug Lab: uncaught exception in main');
    await lab.page.locator('#notice', { hasText: 'uncaught exception in main' }).waitFor();
    assert.equal(await lab.electronApp.evaluate(({ app }) => app.isReady()), true);
  });

  // ---------- Crashes (lesson 06) ----------
  test('a renderer crash is logged, the page reloads, and a minidump is written', async () => {
    const crashed = new Promise((resolve) => lab.page.once('crash', resolve));
    await lab.page.click('#crashRenderer');
    await crashed;
    // GOTCHA: after a crash this Playwright `page` is dead for good. Every
    // call on it throws "Target crashed", even after main reloads the window.
    // So check the reloaded page FROM MAIN, via webContents.executeJavaScript.
    await waitUntil(
      () =>
        lab.electronApp.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0]
            .webContents.executeJavaScript("document.getElementById('notice')?.textContent ?? ''")
            .then((text) => text.includes('The page crashed'))
            .catch(() => false),
        ),
      { timeout: 15_000, message: 'the "page crashed" notice after the reload' },
    );
    const content = await waitForLog(lab.logFile, 'renderer gone');
    assert.match(content, /reason: 'crashed'/); // process.crash() = a real native crash
    const dumps = await waitUntil(() => findDumps(path.join(lab.userData, 'Crashpad')).length > 0, {
      timeout: 15_000,
      message: 'a .dmp file',
    });
    assert.ok(dumps);
  });
});

describe('Bug Lab: main-process crash', () => {
  test('crashing MAIN closes the app and leaves a minidump', async () => {
    const lab = await launchBugLab();
    try {
      const closed = lab.electronApp.waitForEvent('close', { timeout: 15_000 });
      await lab.page.click('#crashMain');
      await closed; // the whole app is gone: no JS handler ran, only Crashpad
      const dumps = await waitUntil(() => {
        const found = findDumps(path.join(lab.userData, 'Crashpad'));
        return found.length > 0 ? found : null; // [] is truthy, so check the length
      }, {
        timeout: 15_000,
        message: 'a .dmp file',
      });
      assert.ok(dumps.length >= 1);
    } finally {
      await closeBugLab(lab);
    }
  });
});
