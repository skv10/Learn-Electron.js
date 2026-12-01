# Lesson 06 · ✅ Checkpoint: Angular Desk, production-ready habits

The plan calls Phase 6 "ongoing" and names no checkpoint, so here's one that covers its four bullets:

> ✅ *"Angular Desk starts within a time budget with lazy-loaded pages, runs heavy work off the main thread, passes a leak test, and a CI pipeline tests it from a clean checkout and builds its installer."*

## Run
```powershell
cd C:\Learn_electron\Electron\Phase_6\checkpoint-angular
npm install           # offline, from the npm cache
npm run test:all      # 26 Angular + 33 main-process + 14 E2E tests
cd ..
npm run ci:local      # the CI pipeline, in a clean copy
```

## What changed from the Phase 5 checkpoint
Search the code for **`PHASE 6`**.

| Change | Where | Lesson |
|---|---|---|
| Lazy-loaded pages (`loadComponent`): initial bundle 319.28 → 304.46 kB | `src/app/app.routes.ts` | 01 |
| `first screen after N ms` in the log on every start | `electron/main.ts` (`ready-to-show`) | 01 |
| **Analyze** button: word statistics in a **utilityProcess** | `electron/text-stats.ts`, `electron/analyze-worker.ts`, `doc:analyze` in `main.ts`, `electron-api.ts`, `preload.ts`, `ElectronService`, `DocumentService`, `pages/editor.ts` | 02 |
| Unit tests for the analysis and `analyze()` | `electron/text-stats.test.ts`, `document.service.spec.ts`, fake service | 02, Phase 5 |
| Performance + leak E2E tests | `e2e/phase6.e2e.mjs` | 01–03 |
| `dist:ci` script; `mac:` / `linux:` targets | `package.json`, `electron-builder.yml` | 04 |
| GitHub Actions + Dependabot templates | `../ci/github-actions/` | 04, 05 |

## The Phase 6 E2E tests (`e2e/phase6.e2e.mjs`), real output
```
✔ startup: the first screen appears within 3000 ms
  chunks at startup: 1, after opening the editor: 2
✔ lazy pages: the editor chunk is loaded on the first visit, not at startup
  analysis: 271 ms in the utility process, worst main ping 5 ms
✔ analyze: 4 MB in a utility process, while main keeps answering
  before: {"documents":1,"nodes":176,"jsEventListeners":23,"zoneListeners":4,"heapMB":4.96}
  after:  {"documents":1,"nodes":176,"jsEventListeners":23,"zoneListeners":4,"heapMB":5.46}
✔ leaks: 60 page changes later, DOM nodes and listeners are back where they were
```
Two of these needed a second approach, both now explained in the test file:
- **Lazy chunks**: `performance.getEntriesByType('resource')` records nothing for `file://` scripts. The test listens to V8's `Debugger.scriptParsed` events over the DevTools protocol instead.
- **Leaks**: the first version couldn't see a deliberately added listener leak, because of Zone.js (lesson 03). It now counts Zone's own listener lists and **does** catch it (*"window/document listeners 8 → 18"*).

### Why "main ping" during the analysis?
`electronApp.evaluate(() => 0)` has to go through main's event loop, so how long it takes is how long main is busy. The 4 MB analysis takes ~270 ms of CPU. In main, every menu click and IPC call would wait that long; in the utility process, main answered within 5 ms.

## CI
- `npm run ci:local -- --skip-dist` passed from a clean copy: `npm ci --offline` 124 s, then 26 + 33 + 14 tests (lesson 04 has the summary).
- `ci/github-actions/build.yml` runs the same steps on Windows, macOS and Linux runners. It's a template: it would run only after you copy it to `.github/workflows/` and push.

## Not verified on this machine
- **The installer step** (`npm run dist:ci`, the last step of `ci:local`). electron-builder can download tools when they're missing from its cache. The tools Phase 4 used are cached, but running it was held back to ask you first (see the README).
- **The macOS and Linux jobs** of the workflow (no Mac or Linux here, and no GitHub run).
- **The utility process inside the packaged app** (`app.asar`). `utilityProcess.fork()` is documented to work with ASAR paths, but it was only run unpackaged here.

## Checklist
- [ ] `npm run test:all` in `checkpoint-angular` passes
- [ ] You can explain the numbers in each Phase 6 E2E test, and why each budget is generous
- [ ] Re-add the `document.addEventListener('keydown', …)` leak to `pages/home.ts` and watch the leak test fail
- [ ] Move the analysis into main (call `analyzeText()` directly in the handler) and watch the "main keeps answering" test fail
- [ ] `npm run ci:local` passes
- [ ] You can say which steps of `build.yml` would differ on macOS and Linux, and why

## 🧪 TRY IT
1. Make the analyzer process long-lived: fork it once, reuse it for every request, restart it if it exits. What do you need for "which answer belongs to which request"?
2. Add a startup-time budget for **dev mode** too (`npm start`). Why would it be much higher, and is it worth testing?
3. Add a step to `ci-local.mjs` that runs `npm run electron:versions` and fails if a shipped dependency contains a `.node` file. When would you want that rule?
