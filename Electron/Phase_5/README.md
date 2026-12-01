# Phase 5: Debugging, Testing & Quality (Practical)

One small app, the **Bug Lab**, with **4 planted bugs** and buttons that make trouble on purpose (exceptions, crashes, freezes). You use it to practise every Phase 5 tool: debuggers for main and the renderer, unit tests, Playwright E2E tests, logging and crash reports. Then the **checkpoint** adds tests, logging and crash reporting to the real Angular app from Phase 4.

**For each lesson:** read `lessons/NN-*.md` → run the commands → find or fix the bug → do the 🧪 TRY IT tasks.

## Setup
```powershell
cd C:\Learn_electron\Electron\Phase_5
npm install        # Electron 45.5, electron-log 5.4, playwright-core 1.65
npm start          # the Bug Lab
```
Every package was installed from the local npm cache (`npm install --offline`), except **electron-log**, which was downloaded once from the npm registry (with your OK). Nothing else here goes online: no Playwright browsers (it drives your Electron), no crash upload, no remote logging.

## The planted bugs
| Bug | Where | Symptom | Found with |
|---|---|---|---|
| 🐞 1 | `bug-lab/lib/stats.js` (main) | Count words: wrong number | breakpoint in main (01), unit test (03) |
| 🐞 2 | `bug-lab/lib/folder-size.js` (main) | Measure folder: `0 files · 0 bytes` | stepping through async code (01); the test runner flags it (03) |
| 🐞 3 | `bug-lab/renderer.js` | Clock counts 2, 3, 4… per tick after Stop/Start | DevTools (02), E2E test (04) |
| 🐞 4 | `bug-lab/renderer.js` | "Loading app info…" forever | DevTools Console (02), **main.log** (05) |

Their tests are marked `todo`: they run and show the failure, but don't fail the run. One exception, on purpose: until BUG 2 is fixed, `npm test` ends with **1 failure**. That's Node's test runner noticing BUG 2's forgotten promises by itself (lesson 03). Answers are in the lessons, folded away. **Checked:** with all 4 fixed and the `todo`s removed, all 20 unit and 13 E2E tests pass.

## Lessons
| # | Lesson | Run | You learn |
|---|---|---|---|
| 01 | [Debug main](lessons/01-debug-main.md) | `inspect-demo`, `debug`, VS Code F5 | `--inspect` / `--inspect-brk`; VS Code `launch.json`; `chrome://inspect`; logpoints; **what a debugger really sends** (CDP); TS source maps; why the installed app ignores `--inspect` |
| 02 | [Debug the renderer](lessons/02-debug-renderer.md) | `Ctrl+Shift+I`, `debug:renderer` | DevTools in Electron; page world vs **isolated (preload) world**; `--remote-debugging-port`; main + renderer debugging at once; IPC isn't in the Network tab; leak hunting |
| 03 | [Unit tests](lessons/03-unit-tests.md) | `npm test`, `checkpoint:test` | `node:test`; designing code so it **doesn't need Electron**; Vitest for main's TS; `vi.mock('electron')`; Angular `ng test` (Vitest + jsdom) with a **fake ElectronService**; testing Zone.js re-entry |
| 04 | [E2E with Playwright](lessons/04-e2e-playwright.md) | `npm run test:e2e` | `_electron.launch()`; `page` vs `electronApp.evaluate()`; **replacing native dialogs**; clicking native menus; screenshots and traces; Electron-specific gotchas |
| 05 | [Logging](lessons/05-logging.md) | `npm run logs` | electron-log for main **and** page; levels, rotation, scopes; catching uncaught errors everywhere; what never to log |
| 06 | [Crashes](lessons/06-crash-reporting.md) | `npm run crashes` | Exception vs crash; `crashReporter` + minidumps; `render-process-gone`; `unresponsive`; Sentry and other options |
| ✅ | [Checkpoint](lessons/07-checkpoint.md) | `checkpoint-angular`: `npm run test:all` | Angular Desk with 24 Angular + 28 main-process unit tests, 10 E2E tests, electron-log and crashReporter |

## Layout
```
Phase_5/
├── bug-lab/                ← the app: main.js, preload.js, renderer.js, index.html, styles.css
│   └── lib/                ← plain logic used by main (BUG 1, BUG 2, window-state)
├── tests/
│   ├── unit/               ← node:test, no Electron (lesson 03)
│   └── e2e/                ← Playwright + node:test (lesson 04)
├── scripts/                ← inspect-demo (a tiny debugger), show-logs, list-crashes
├── .vscode/launch.json     ← debug configurations: open the Phase_5 FOLDER in VS Code
├── lessons/                ← 01–07, read these
├── checkpoint-angular/     ← Angular Desk + tests + logging (own package.json and node_modules)
└── test-results/           ← screenshots / traces from E2E runs (git-ignored)
```

## All commands
| Command | Does |
|---|---|
| `npm start` | Run the Bug Lab (`npm start -- --devtools` opens DevTools) |
| `npm run debug` / `debug:brk` | Main with `--inspect=9229` / paused before line 1 |
| `npm run debug:renderer` | With `--remote-debugging-port=9223` |
| `npm run inspect-demo` | A script that debugs main over CDP and shows you BUG 1 |
| `npm test` | Unit tests (`node:test`) |
| `npm run test:e2e` | E2E tests (`E2E_KEEP_DATA=1` keeps userData, `E2E_TRACE=1` records a trace) |
| `npm run test:all` | Both |
| `npm run logs [-- "<App name>" <lines>]` | Where the log file is + its end |
| `npm run crashes [-- "<App name>"]` | List minidumps |
| `npm run checkpoint:test` / `checkpoint:e2e` | Shortcuts into `checkpoint-angular` |

## What's verified, and how
| Claim | Checked by |
|---|---|
| Bugs reproduce; fixes make all tests pass | Fixed all 4 in place, ran 20 unit + 13 E2E tests (all green), restored the bugs |
| Angular specs really catch bugs | Removed `zone.run()` in ElectronService → the zone test failed; marked a cancelled save as saved → its test failed |
| `--inspect-brk` + CDP breakpoints | `npm run inspect-demo` output in lesson 01 |
| `--remote-debugging-port` exposes the page | `http://127.0.0.1:9223/json/list` returned the Bug Lab page |
| Log contents, crash dump sizes and metadata | Real output from E2E runs, quoted in lessons 05–07 |
| `unresponsive` timing | A separate Electron script with input every 2 s: fired at ~17 s |
| Menu accelerators don't fire from Playwright | Ctrl+6 / Ctrl+S via `page.keyboard` did nothing |
| `window.confirm()` is a Playwright `dialog` event | `dismiss()` made it return `false` |
| **Not** checked | VS Code configs clicked through (written from the documented settings); a packaged build of the Phase 5 checkpoint (`npm run dist`), since electron-builder might download tools |

## Gotchas found while building this phase
All of these happened for real (Windows 11, Node 26.8, Electron 45.5, Playwright-core 1.65, Angular 22.3, Vitest 4.1):

1. **The page's `<title>` replaces `BrowserWindow`'s `title`** as soon as it loads. (04)
2. **After a renderer crash, Playwright's `page` is dead for good** ("Target crashed"), even after a reload. Check the new page from main. (04)
3. **Playwright launches main with `--inspect=0`**, so Phase 4's `enableNodeCliInspectArguments: false` fuse blocks it on the installed app. (04)
4. **Menu accelerators don't fire from `page.keyboard.press()`**: click menu items from main. (04)
5. **`'unresponsive'` needs unanswered input for ~15 s.** A long freeze with no input fires nothing. (06)
6. **`node:test` flags floating promises**: *"generated asynchronous activity after the test ended"* was BUG 2. (03)
7. **electron-log's `{processType}` says `main` for renderer lines**, and an `Error` passed to `__electronLog` arrives without its stack. (05)
8. **A Zone.js `TestBed` doesn't run change detection by itself**: `@if` blocks stayed empty until `fixture.autoDetectChanges()`. (03)
9. **`require('electron')` in plain Node is a path string**, so tests of files that import `'electron'` need `vi.mock('electron')`. (03)
10. **`{ ...fs.statSync(f) }` loses `mtime`** in Node 26 (getters, not own properties). (`scripts/list-crashes.mjs`)
11. **A main-process minidump is ~34 MB**, a renderer's ~0.4 MB. Mind disk space and upload size. (06)

## Cleaning up
```powershell
Remove-Item -Recurse test-results, checkpoint-angular\test-results -ErrorAction SilentlyContinue
Remove-Item -Recurse "$env:APPDATA\Bug Lab", "$env:APPDATA\Angular Desk"   # logs, crash dumps, window state
# E2E runs delete their own temp folders (%TEMP%\bug-lab-e2e-*, desk-e2e-*) unless E2E_KEEP_DATA=1
```

✅ **Phase 5 checkpoint:** *"Your Angular + Electron app has unit tests with a mocked `ElectronService`, an E2E test that launches it and saves a file, and a log file that records errors from both main and Angular."* → [`lessons/07-checkpoint.md`](lessons/07-checkpoint.md)
