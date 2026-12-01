# Lesson 03: Unit tests: main-process logic and Angular

**Goal:** test most of your app **without starting Electron**: plain logic with Node's test runner, main-process TypeScript with Vitest, and your Angular code with `ng test` and a fake `ElectronService`.

## Run
```powershell
npm test                              # Bug Lab: node:test, ~0.1 s
node --test --watch tests/unit/stats.test.mjs   # re-run on every save
cd checkpoint-angular
npm test                              # Angular: ng test (Vitest + jsdom), 24 tests
npm run test:main                     # main-process TS: Vitest, 28 tests, ~0.3 s
```

## The test pyramid for an Electron app
```
            ▲  E2E (lesson 04): real Electron, real windows   few, slow (seconds each)
           ▲▲▲  Component tests: Angular + jsdom, fake ElectronService
         ▲▲▲▲▲▲▲  Unit tests: pure functions, services           many, fast (milliseconds)
```
Most bugs are in **logic** (a word count, a title, a validation, state after Save). Logic doesn't need a window. The trick is to **write the code so it doesn't need Electron**:

| Code | How to test it |
|---|---|
| Pure logic (`lib/stats.js`, `main-logic.ts`) | Call it. No mocks. **Prefer moving code here** |
| Logic that needs Electron *data* (`lib/window-state.js` needs the displays) | Pass the data **in** (`restoreBounds(saved, workAreas, size)`). Tests make up fake displays |
| Code that calls Electron *APIs* (`menu.ts`) | `vi.mock('electron', …)` replaces the module. Works, but it's brittle: use it for wiring, not logic |
| Angular code | `ng test` + fake `ElectronService` (one service to fake, thanks to Phase 2) |
| File code (`lib/folder-size.js`) | **Real files** in `os.tmpdir()`. Simpler and more honest than mocking `fs` |

## Part 1: Bug Lab with `node:test` (built into Node)
`tests/unit/*.test.mjs`. No packages: `node:test` + `node:assert/strict`.
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../../bug-lab/lib/stats.js';   // ESM test can import CommonJS

test('ignores repeated spaces', { todo: 'BUG 1' }, () => {
  assert.equal(summarize('one   two').words, 2);
});
```
- `{ todo: '…' }` runs the test and shows its failure, but **doesn't fail the run**. The tests for the planted bugs are all `todo`: 7 here (shown as `⚠ … # BUG 1`) and 4 in the E2E suite. Fix the bug → they pass → delete the `todo`.
- Notice that `'hello world' → 2` **passes even with BUG 1**. Happy-path tests prove very little. The table-driven cases (`'   '`, `''`, tabs, `\r\n`) are where bugs live.

### What `npm test` says about BUG 2 (the runner caught it for us)
Before you fix BUG 2, `npm test` reports **1 failure** that isn't a `todo`:
```
Error: Test "adds up files in sub-folders" … generated asynchronous activity after the test
ended. This activity created the error "Error: ENOENT: no such file or directory, stat
'…\folder-size-6sqjhI\sub\deeper\c.txt'" and would have caused the test to fail…
```
Translation: `folderSize()` returned, the test finished, `after()` deleted the temp folder, and **then** the forgotten `stat()` calls from `forEach(async …)` ran and failed. That's BUG 2, described by the test runner. Fix it (lesson 01) and the message disappears.

## Part 2: main-process TypeScript with Vitest (`checkpoint-angular/electron/*.test.ts`)
Code from `main.ts` that only turns data into data moved to **`electron/main-logic.ts`** (`windowTitle`, `checkContent`, `parseDocState`). `main.ts` imports it; `main-logic.test.ts` tests it:
```ts
it.each([null, undefined, 'dirty', 1, {}])('turns %o into a clean, untitled state', (junk) => {
  expect(parseDocState(junk)).toEqual({ dirty: false, name: null });
});
```
Phase 1's "never trust the renderer" rule is now tested, not just written down.

**Mocking Electron itself (`menu.test.ts`).** Outside Electron, `require('electron')` returns the **path to electron.exe** (a string), not the API. `vi.mock('electron', () => ({ Menu: { buildFromTemplate: vi.fn(…) }, app: …, … }))` replaces it. The fake captures the menu template and the test inspects it like data: File → Save has `id: 'save'`, starts disabled, `Ctrl+S`, and clicking it sends `{ type: 'save' }`.

Where things live:
- `vitest.main.config.mts`: `environment: 'node'`, `include: ['electron/**/*.test.ts']`. Separate from `ng test`, which builds its own Vitest config.
- `electron/tsconfig.json` **excludes** `*.test.ts`, so tests never reach `dist-electron/` and the installer.

## Part 3: Angular with `ng test` (Vitest + jsdom)
Angular 21+ runs unit tests with **Vitest** by default (`@angular/build:unit-test` in `angular.json`, `tsconfig.spec.json`, and `vitest` + `jsdom` in devDependencies). Karma/Jasmine projects still work: the plan's *"your existing Angular tests still work"* holds, since tests run in jsdom or a browser and never see Electron.

**The one fake: `src/testing/fake-electron.service.ts`**
```ts
TestBed.configureTestingModule({
  providers: [{ provide: ElectronService, useValue: createFakeElectron() }],
});
fake.saveFile.mockResolvedValueOnce(null);          // "the user pressed Cancel"
fake.menu.next({ type: 'save' });                    // "the user clicked File → Save"
expect(fake.saveFile).toHaveBeenCalledWith('hello');
```
`fake satisfies Partial<Record<keyof ElectronService, unknown>>` makes the compiler check the fake against the real service: rename a method and the fake stops compiling.

| Spec | Tests | Notice |
|---|---|---|
| `document.service.spec.ts` | dirty state → main, save / save as / cancel / failure (logged), open, *New* asks first, **native menu command → navigate + save**, browser download fallback | `TestBed.tick()` runs pending `effect()`s; `vi.waitFor()` for async chains |
| `electron.service.spec.ts` | browser fallback; with a fake **`window.electronAPI`**: forwarding, **IPC callbacks re-enter the Angular zone** (Phase 2 gotcha #3), unsubscribe removes the IPC listener | Fakes one level lower, only in this spec |
| `pages/editor.spec.ts` | Save button disabled → enabled after typing, Save sends the textarea's text, Electron vs browser help text | Real component + real DocumentService + fake ElectronService |
| `core/logging.spec.ts` | LoggerService → `__electronLog` or console, Errors sent as stacks; ErrorHandler logs and never throws | |

**Checked that these tests catch real bugs** (mutation testing by hand): removing `zone.run()` from `ElectronService.menuCommand$` fails the zone test; marking a cancelled save as saved fails *"a cancelled Save dialog keeps the changes"*. A test that can't fail is worse than no test.

### Gotchas found while writing these
1. **Zone.js TestBed doesn't run change detection for you.** The editor spec rendered nothing inside `@if` until `fixture.autoDetectChanges()`. Zoneless apps get automatic change detection in tests; this app uses Zone.js (like most existing apps).
2. **`ElectronService` reads `window.electronAPI` once, at construction.** Set the fake **before** `TestBed.inject()`, and `delete window.electronAPI` in `afterEach`.
3. **jsdom isn't a full browser**: no `URL.createObjectURL`, no downloads, `window.confirm` does nothing. Stub exactly those (`vi.spyOn(window, 'confirm').mockReturnValue(false)`).
4. **`require('electron')` in Node = a path string.** Any test that imports a file that imports `'electron'` needs `vi.mock('electron')`, including indirect imports (`menu.ts` → `diagnostics.ts` → `electron-log`).

## 🧪 TRY IT
1. Fix BUG 1 and BUG 2, remove the `todo`s, and get `npm test` fully green.
2. Debug a test: open `tests/unit/window-state.test.mjs` in VS Code, breakpoint inside `restoreBounds`, F5 on **"Debug the current unit test file"**.
3. In `checkpoint-angular`, run `npx vitest --config vitest.main.config.mts` (watch mode for main's tests) and break `windowTitle()` in `main-logic.ts`: drop the `●`. Which tests fail? Fix it, then do the same with `npm run test:watch` (Angular) and `DocumentService.save()`.
4. Add an "Open Recent" list to `main-logic.ts` (`addRecent(list, path)`: newest first, no duplicates, max 5), test-first. Then use it in `main.ts`.
