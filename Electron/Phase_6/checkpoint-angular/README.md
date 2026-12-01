# Phase 6 Checkpoint: Angular Desk, production-ready habits

> ✅ *"Angular Desk starts within a time budget with lazy-loaded pages, runs heavy work off the main thread, passes a leak test, and a CI pipeline tests it from a clean checkout and builds its installer."*

```powershell
cd C:\Learn_electron\Electron\Phase_6\checkpoint-angular
npm install           # all packages come from the local npm cache
npm run test:all      # Angular unit + main-process unit + E2E (incl. performance and leak tests)
npm run dist:ci       # what CI runs to build the installer (electron-builder --publish never)
cd ..; npm run ci:local   # the whole CI pipeline in a clean copy
```
What changed, the real test output and the checklist: see [`../lessons/06-checkpoint.md`](../lessons/06-checkpoint.md). Search the code for `PHASE 6`.

| New in Phase 6 | Files |
|---|---|
| Lazy-loaded pages | `src/app/app.routes.ts` |
| Startup time in the log | `electron/main.ts` (`first screen after N ms`) |
| Analyze in a utility process | `electron/text-stats.ts`, `electron/analyze-worker.ts`, `doc:analyze` in `electron/main.ts` |
| Performance and leak E2E tests | `e2e/phase6.e2e.mjs` |
| CI build script, mac/linux targets | `dist:ci` in `package.json`, `electron-builder.yml` |
| CI templates | `../ci/github-actions/build.yml`, `dependabot.yml` |

| From Phase 5 | Files |
|---|---|
| Crash reporter + electron-log | `electron/diagnostics.ts` |
| Testable main-process logic | `electron/main-logic.ts` + `electron/*.test.ts`, `vitest.main.config.mts` |
| Angular → log file | `src/app/core/logger.service.ts`, `logging-error-handler.ts` |
| Unit tests | `src/**/*.spec.ts`, `src/testing/fake-electron.service.ts`, `tsconfig.spec.json` |
| E2E tests | `e2e/desk.e2e.mjs` |

Everything below is the Phase 3 README. The paths already point to `Phase_6\checkpoint-angular`.

---

# Phase 3 Checkpoint: native menu, tray icon, saving to disk

> ✅ *"Add a native menu, a tray icon, and saving a file to disk to your app."*

This is the **Phase 2 Angular app** (lessons 1–5 are unchanged, see `Phase_2/README.md`) with Phase 3 desktop features added on top, the same way you'd add them to your real project:

| Feature | Where | From exercise |
|---|---|---|
| Native app menu: File (New/Open/Save/Save As/Close to Tray/Quit), Edit, Go, View, Help | `electron/menu.ts` | 01 |
| Tray icon: show/hide on click, New/Open/Save, Quit, yellow dot when there are unsaved changes | `electron/tray.ts` | 02 |
| Save / Save As to disk, atomic writes, main remembers the path | `electron/main.ts` → `file:save`, `file:save-as` | 03, 05 |
| ✕ hides to the tray; quitting with unsaved changes asks first | `electron/main.ts` → `close` / `before-quit` | 02, 03 |
| Title shows `● name · page` | `electron/main.ts` → `page-title-updated` | 03 |
| Page 6 "Checkpoint: Editor" | `src/app/pages/editor.ts` | — |
| App-wide document state + menu command handling | `src/app/core/document.service.ts` | — |

Search the code for **`PHASE 3`** to find every change.

## Run
```powershell
cd C:\Learn_electron\Electron\Phase_6\checkpoint-angular
npm install
npm run prod     # build + Electron from file:// (no dev server needed)
npm start        # dev mode: ng serve + Electron (port 4200 must be free)
npm run web      # browser only: no menu/tray; Open = file picker, Save = download
```

Then:
1. Open **Go → Checkpoint: Editor** (Ctrl+6), type something. **File → Save** becomes enabled, the title gets `●`, and the tray icon gets a yellow centre.
2. Press **Ctrl+S**: a Save dialog appears the first time. Press it again: it saves straight to the same file.
3. Go to another page and press **Ctrl+O**: the app switches to the editor and opens the file.
4. Close the window with **✕**: it hides. **Left-click the tray icon** to get it back.
5. Type something, then **Quit** from the tray: you're asked about the unsaved changes.

## How a menu click travels
```
 File → Save (menu.ts)                        tray → "Save" (tray.ts)
        │ deps.send({ type: 'save' })                │
        └──────────────► sendCommand() in main.ts ◄──┘
                         showWindow() + webContents.send('menu:command', cmd)
                                   │
 preload.ts         onMenuCommand → subscribe('menu:command')
                                   │
 ElectronService    menuCommand$  (Observable, NgZone.run)
                                   │
 DocumentService    handle(cmd): navigate to /editor, then save()
                                   │ electron.saveFile(content)
 preload.ts         ipcRenderer.invoke('file:save', content)
                                   │
 main.ts            ipcMain.handle('file:save') → dialog the first time → atomic write
                                   │ returns { path, name, size }
 DocumentService    savedContent = content → dirty() = false
                    effect() → setDocumentState({ dirty, name }) ─► main: menu, tray, title
```

## Design decisions worth copying into your project
- **Commands go to a root service, not a component.** File → Save works on every page, even when the window is hidden in the tray. A component only exists while its route is shown and would miss those commands.
- **Root services are lazy.** `App` injects `DocumentService` so it's created at startup. Without that line, menu clicks are lost until someone opens the editor.
- **The page never sends a path.** Main picks the path with a dialog and remembers it. The page only sends *content*, so a compromised page can't overwrite `C:\Windows\…`.
- **`MenuCommand` is a union type** in the shared contract (`electron-api.ts`). Add a command there and the compiler shows every place that needs updating.
- **Quit is NOT `{ role: 'quit' }`.** Our own Quit item goes through `app.quit()` → `before-quit` → `close`, where the unsaved-changes check lives.
- **Still web-compatible.** In a browser, `menuCommand$` never emits, Open uses a file picker, and Save downloads a Blob.

## 🧪 TRY IT
See the bottom of `electron/main.ts`: Save/Don't save/Cancel on quit, Open Recent, remembering window state and settings.
