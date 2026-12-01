# Lesson 04: End-to-end tests with Playwright

**Goal:** start the **real** app from a test, click through it, and check the results in the page, in the main process, and on disk. Including the parts Playwright can't touch directly: native dialogs and native menus.

## Run
```powershell
npm run test:e2e                      # Bug Lab: 13 tests (4 are the planted bugs, as todo), ~10 s
E2E_KEEP_DATA=1 npm run test:e2e      # keep each run's userData folder (logs, dumps) to look at
E2E_TRACE=1 npm run test:e2e          # also record a Playwright trace → test-results\*.zip
cd checkpoint-angular
npm run e2e                           # build, then 10 tests against Angular Desk, ~6 s
```
In PowerShell, set the variables first: `$env:E2E_KEEP_DATA=1; npm run test:e2e`.

## The setup used here
| Piece | Here | Alternative |
|---|---|---|
| Driver | **`playwright-core`** `_electron.launch()` | Same API in `@playwright/test` |
| Runner | **`node:test`** (built into Node) | `@playwright/test` gives fixtures, retries, parallel workers, an HTML report and the trace viewer. A good upgrade for a real project |
| Browsers | **none downloaded**: Playwright drives *your* Electron binary | |

`@playwright/test` wasn't in this machine's npm cache, so Phase 5 uses Node's runner to avoid another download. The Electron part, which is the part that matters, is identical.

## The core API (`tests/e2e/helpers.mjs`)
```js
import { _electron as electron } from 'playwright-core';

const electronApp = await electron.launch({
  executablePath: require('electron'),        // in Node: the path to electron.exe
  args: [ROOT],                               // = `electron .`
  env: { ...process.env, BUG_LAB_USER_DATA: tmpDir },   // a clean userData per run
});
const page = await electronApp.firstWindow(); // a normal Playwright Page = the RENDERER

await page.click('#count');                   // renderer: click, fill, read text, screenshot
await page.locator('#countResult', { hasText: 'words' }).waitFor();

await electronApp.evaluate(({ app }) => app.getName());   // runs IN MAIN; 1st arg = the electron module
```
Two handles, two processes: **`page`** for the window, **`electronApp.evaluate()`** for main. A good E2E test usually checks both, plus the disk.

## Native dialogs and menus: replace them in main
Playwright clicks **inside web pages**. A native Save dialog is a Windows window: the test would hang forever. So the test swaps out the function main calls:
```js
await electronApp.evaluate(({ dialog }, filePath) => {
  dialog.showSaveDialog = async () => ({ canceled: false, filePath });
}, target);          // 2nd argument is passed in; it must be JSON-serialisable
await page.click('#export');
// …then read `target` from disk and check its content
```
The same trick covers `showMessageBox` ("Discard changes?"), `showOpenDialog`, `shell.openExternal` and `Notification`. The checkpoint's quit test makes `showMessageBox` answer *Cancel* and checks the app is still open.

**Native menus:** `page.keyboard.press('Control+S')` does **not** trigger menu accelerators (checked: Ctrl+6 and Ctrl+S did nothing). The keys go to the page, not to the OS menu. Click the menu item from main instead:
```js
await electronApp.evaluate(({ Menu }) => {
  Menu.getApplicationMenu().items.find((i) => i.label === '&File').submenu.items.find((i) => i.label === 'Save').click();
});
```
(`clickMenu(desk, 'File', 'Save')` in `checkpoint-angular/e2e/desk.e2e.mjs`.)

## What the Bug Lab tests show
| Test | Technique |
|---|---|
| window opens, title | `page.title()` **and** `BrowserWindow.getTitle()` from main |
| page is sandboxed | `page.evaluate(() => typeof window.require)` → `'undefined'`. A security regression test |
| BUG 1–4 (`todo`) | they fail now, they'll guard the fixes later |
| Export report / Cancel | stubbed `dialog.showSaveDialog`, then read the file |
| logs reach main.log | click, then poll the **log file** (lesson 05) |
| uncaught exception in main | the app survives, a notice appears, the log has the stack |
| renderer crash | reload + notice + a `.dmp` on disk (lesson 06) |
| main crash | `electronApp.waitForEvent('close')`, then a `.dmp` on disk |

## Gotchas found while writing these tests
1. **The page's `<title>` replaces the window title.** `main.js` says `title: 'Bug Lab 1.0.0'`, but the window says `Bug Lab` as soon as `index.html` loads. The first test caught it. The Angular app keeps its own title by calling `event.preventDefault()` on `'page-title-updated'`.
2. **After a renderer crash, the Playwright `page` is dead for good.** Every call throws `Target crashed`, even after main reloads the window. The test checks the reloaded page **from main** with `webContents.executeJavaScript(…)`.
3. **`getByText('✔ saved')` matched two elements** (it's a case-insensitive substring match, so "✔ Saved 21 bytes…" matched too) → a strict-mode error. Use `{ exact: true }` or a `data-testid`.
4. **`[]` is truthy.** `waitUntil(() => findDumps(dir))` "succeeded" on an empty array. Check `.length`.
5. **Playwright starts main with `--inspect=0`.** You can see it in the log (`debugger can attach at ws://127.0.0.1:63356/…`). That's how it controls main, and it's why the Phase 4 fuse **`enableNodeCliInspectArguments: false` blocks Playwright on the packaged app**. Options: test the unpackaged build (what we do), or build a test-only package with that fuse on.
6. **"Page frozen" isn't E2E-tested.** Chromium only fires `'unresponsive'` after **~15 s of unanswered input** (lesson 06). In a plain Electron script, sending keys every 2 s during a freeze triggered it at ~17 s. Under Playwright, the same freeze plus one key press produced no event within 30 s. (A likely reason: Chromium relaxes hang detection while a debugger is attached, and Playwright is one.) A 30 s test that might not fire isn't worth it.
7. **One app per `describe`, not per test.** Starting Electron takes ~1 s; 10 tests × 1 s adds up. The price: tests share state (the checkpoint tests run in order on purpose: dirty → save → save again → cancel → quit). Tests that **kill** the app (main crash) get their own launch.
8. **A clean `userData` per launch** (`BUG_LAB_USER_DATA` / `DESK_USER_DATA`), deleted afterwards. Otherwise window positions, logs and dumps from the last run leak into this one.

## Screenshots and traces
- `afterEach` saves `test-results/<test name>.png` for every test: the first thing to look at when one fails.
- `E2E_TRACE=1` records a Playwright trace (DOM snapshots + screenshots of every action) to `test-results/bug-lab-trace.zip`. Open it with `npx playwright-core show-trace test-results\bug-lab-trace.zip` (that may need to download a browser for the viewer: ask first) or by dragging the zip onto trace.playwright.dev (an outside website; the file is read in your browser).

## Unit or E2E?
E2E tests are slow and break more easily, but they're the **only** tests that see main + preload + renderer + OS together: the window title, the menu state, files on disk, the log, crashes. Keep them few and about whole features ("save a file"). Push everything else down to unit tests (lesson 03).

## 🧪 TRY IT
1. Fix BUG 3 and BUG 4 (lesson 02), remove their `todo`s, run `npm run test:e2e`.
2. Write a test that stubs `dialog.showSaveDialog` to **throw** (`async () => { throw new Error('disk on fire') }`). What does the page show? Is the error in `main.log`? (Hint: `handle()` in `main.js`.)
3. Add a test: *"Count words with an empty textarea shows 0 words"*. Does it pass before you fix BUG 1?
4. In `checkpoint-angular/e2e/desk.e2e.mjs`, add a test for File → **New** with unsaved changes: Angular uses `window.confirm()`. How do you answer it? (Hint: `page.on('dialog', (d) => d.dismiss())`. That one is a *web* dialog, so Playwright **can** handle it: checked, `confirm()` arrives as a `dialog` event and `dismiss()` makes it return `false`.)
