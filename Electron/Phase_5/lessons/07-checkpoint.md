# Lesson 07 · ✅ Checkpoint: Angular Desk, tested and observable

The plan doesn't name a checkpoint for Phase 5, so here's one in the same spirit as the others:

> ✅ *"Your Angular + Electron app has unit tests with a mocked `ElectronService`, an E2E test that launches it and saves a file, and a log file that records errors from both main and Angular."*

## Run
```powershell
cd C:\Learn_electron\Electron\Phase_5\checkpoint-angular
npm install          # everything comes from the local npm cache
npm test             # Angular unit tests      → 24 passed
npm run test:main    # main-process unit tests → 28 passed
npm run e2e          # build + E2E             → 10 passed
npm run test:all     # all three
```

## What changed from the Phase 4 checkpoint
Search the code for **`PHASE 5`**.

| Change | Where | Lesson |
|---|---|---|
| crashReporter + electron-log, started before anything else | `electron/diagnostics.ts`, top of `main.ts` | 05, 06 |
| `console.*` → `mainLog` (lands in `main.log`) | `electron/main.ts` | 05 |
| Page crash → logged + reloaded | `render-process-gone` in `main.ts` | 06 |
| Pure logic moved out of `main.ts` | `electron/main-logic.ts` | 03 |
| `DESK_USER_DATA` env variable: a clean userData for tests | `diagnostics.ts` | 04 |
| Log file path in Help → About | `electron/menu.ts` | 05 |
| `LoggerService` (→ `window.__electronLog`, console in a browser) | `src/app/core/logger.service.ts` | 05 |
| `LoggingErrorHandler`: every Angular error → `main.log` | `src/app/core/logging-error-handler.ts`, `app.config.ts` | 05 |
| DocumentService logs open/save (names only) and failures | `document.service.ts` | 05 |
| *Throw a test error* button | `pages/editor.ts` | 05 |
| Unit tests: Angular (Vitest + jsdom) | `src/**/*.spec.ts`, `src/testing/`, `angular.json` → `test`, `tsconfig.spec.json` | 03 |
| Unit tests: main process (Vitest, node) | `electron/*.test.ts`, `vitest.main.config.mts` | 03 |
| E2E tests (Playwright) | `e2e/desk.e2e.mjs` | 04 |
| `electron-log` in **dependencies**; `vitest`, `jsdom`, `playwright-core` in devDependencies | `package.json` | Phase 4 lesson 01 |

## The E2E suite (`e2e/desk.e2e.mjs`)
Runs against the **production build** (`file://`, hash routing), in order, on one app:

1. starts from the build; `electronAPI` and `__electronLog` exist, `require` doesn't
2. **Go → Checkpoint: Editor** (native menu, clicked from main) → the Angular router goes to `#/editor`
3. typing → *● unsaved changes* in the page, `●` in the **window title**, **File → Save enabled**
4. **File → Save** with a stubbed Save dialog → the file on disk has the text, title and menu are clean again, `main.log` says `saved 21 bytes to …`
5. the second Save writes to the same file **without** a dialog (the stub would throw if asked)
6. Save As → Cancel keeps the changes
7. *Throw a test error* → `(angular) uncaught error … Test error from the editor` in `main.log`
8. ✕ hides the window to the tray, the app keeps running
9. **Quit** with unsaved changes → `Discard changes to "notes.txt"?` (stubbed `showMessageBox` answers Cancel) → the app is still open
10. renderer crash → `renderer gone` in the log, Angular comes back after the reload

That's the Phase 3 checkpoint's manual checklist, automated.

## What the log looks like
A real one, from an E2E run (paths and the long stack trimmed):
```
[2026-11-29 12:20:27.470] [info]  (main) starting Angular Desk 1.0.0 · Electron 45.5.0 · dev · pid 15640
[2026-11-29 12:20:27.513] [info]  (main) mode=file  dist=C:\…\checkpoint-angular\dist\phase-5-checkpoint\browser
[2026-11-29 12:20:28.324] [info]  (main) saved 21 bytes to C:\…\desk-e2e-X3uB5C\notes.txt
[2026-11-29 12:20:28.531] [info]  (main) saved 14 bytes to C:\…\desk-e2e-X3uB5C\notes.txt
[2026-11-29 12:20:28.840] [error]        (angular) uncaught error Error: Test error from the editor (Phase 5)
    at e.throwTestError (file:///…/browser/main-KLVDWISW.js:5:120681)
    at HTMLButtonElement.<anonymous> (file:///…/browser/main-KLVDWISW.js:4:125832)
    at v.invokeTask (file:///…/browser/polyfills-LVNOU2XZ.js:1:8211)
[2026-11-29 12:20:29.783] [error]        App#render-process-gone: { reason: 'crashed', exitCode: 2, webContents: { id: 1, url: 'file:///…/index.html#/editor' } }
[2026-11-29 12:20:29.785] [error] (main) renderer gone { reason: 'crashed', exitCode: 2 }
```
The production build is minified and has no source maps, so the stack says `e.throwTestError (main-KLVDWISW.js:5:120681)` instead of `EditorPage.throwTestError (editor.ts:…)`. To map them back, keep the build's `.map` files privately (don't ship them, see `electron-builder.yml`) and use them when reading a user's log. Sentry does that automatically if you upload the maps.

## Checklist
- [ ] `npm test`, `npm run test:main` and `npm run e2e` all pass
- [ ] You can explain why the Angular specs never need Electron (one `ElectronService` to fake)
- [ ] You broke something on purpose (e.g. delete `this.zone.run` in `ElectronService.menuCommand$`) and a test caught it
- [ ] `npm run prod`, use the editor, then `npm run logs -- "Angular Desk"`: your actions are in the log
- [ ] In VS Code, **"Desk: main (production build)"** stops on a breakpoint in `electron/main.ts`
- [ ] You know why `npm run e2e` can't run against the **installed** app (the `--inspect` fuse, lesson 04)

## Not verified on this machine
- **The packaged/installed build of this checkpoint.** `npm run dist` should work exactly as in Phase 4 (electron-log is a normal JS dependency, so it's packed automatically), but running electron-builder may need to download tools that aren't cached, so it wasn't run for Phase 5. Check it with `npm run pack`, then look for `node_modules\electron-log` in `release\win-unpacked\resources\app.asar` (Phase 4's `npm run asar:list` shows how).
- **The VS Code launch configurations** were written from the documented settings, not clicked through. The protocol they use was checked with `npm run inspect-demo` and `--remote-debugging-port` (`/json/list`).

## 🧪 TRY IT
1. Add an E2E test for **File → Open**: stub `dialog.showOpenDialog` to return a file you wrote to `desk.userData`, then check the textarea's content.
2. Add a unit test to `document.service.spec.ts`: *"open() with unsaved changes asks first"*. Then run `npm run test:watch` and make it fail on purpose.
3. Give the checkpoint a `crashed.html` page (lesson 06, TRY IT 4) and an E2E test for it.
