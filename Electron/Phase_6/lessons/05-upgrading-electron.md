# Lesson 05: Upgrading Electron regularly

**Goal:** know why you can't stay on one Electron version, what an upgrade changes, and how to do one safely: inventory, rehearsal with your test suite, then the real thing.

## Run
```powershell
npm run electron:versions                  # what you're on, what it contains, what could break
npm run electron:versions -- ..\Phase_4    # a project with a native module
npm run try-electron -- 44.4.3             # rehearse: all tests on another Electron version
npm run try-electron -- 33.4.11
```

## Why upgrade at all
- **Your app ships a browser.** Electron 45.5 contains **Chromium 156**. Every Chromium security fix reaches your users only through a new Electron release.
- **Electron releases a new major about every 8 weeks**, and **only the latest 3 majors get fixes**. So a version is out of support roughly 6 months after it came out. Staying put means shipping known, published security holes.
- Each major can bring a newer Chromium (web features, rendering), a newer Node, and **breaking changes** in Electron's own APIs (listed in Electron's *Breaking Changes* doc for every major).
- Electron also drops old OS versions over time (it follows Chromium's support). Check that your users' OS is still supported.

## Step 1: inventory (`npm run electron:versions`)
```
■ …\Phase_6\checkpoint-angular
  electron   45.5.0   (package.json asks for "^45.5.0")
  contains   Chromium 156.0.8078.109 · Node 24.22.3 · V8 15.6… · NODE_MODULE_VERSION 150
  shipped packages (dependencies + theirs): electron-log
  native modules in them: none (an upgrade can't break a native build)
■ …\Phase_4
  native modules in them (check these on every Electron upgrade):
    better-sqlite3           darwin-arm64.node, darwin-x64.node, linux-arm64.node, …
■ Electron downloads cached: 45.5.0, 33.4.11, 44.4.3 (win32-x64)
```
Things to notice:
- **Electron 45's main process runs Node 24**, while your terminal runs **Node 26**. Code in `main.ts` can only use Node 24 features, even though your build scripts and tests (`node --test`, Vitest) run on 26. Check Node's version inside Electron, not `node -v`.
- **Native modules** are what upgrades break (Phase 4 lesson 03): `NODE_MODULE_VERSION` changes with almost every major. N-API modules with prebuilt binaries (like `better-sqlite3`) usually survive; others need `@electron/rebuild`.
- The script only counts packages the app **ships** (`dependencies`). The first version also listed `lightningcss`, `rolldown`, `vite`…: build tools that run in your terminal's Node, never in Electron.

## Step 2: rehearsal (`npm run try-electron -- <version>`)
`scripts/try-electron.mjs` copies the Perf Lab to a temp folder, installs the other version there (offline, from the cache), and runs **all** tests. Your project isn't touched. Real results:
```
✔ Electron 45.5.0  (current)   25 tests pass
✔ Electron 44.4.3              25 tests pass
✔ Electron 33.4.11             25 tests pass (after two install gotchas, below)
```
Going *down* to older versions here is only because they're what's in the cache. A real upgrade goes *up*, and the newest version would have to be downloaded (an online step).

**This is why Phases 5 and 6 wrote so many tests.** Without them, "try the new Electron" means clicking through the whole app by hand on every upgrade, and people stop doing it.

### Gotchas the rehearsal found
1. **Older Electron packages fetch their binary in a `postinstall` script, and npm 11 doesn't run install scripts** unless the project allows them (`allowScripts`; npm prints *"install-scripts … not yet covered by allowScripts"*). Result: *"Electron failed to install correctly"*. Electron 45 fetches its binary lazily on the first run instead (you saw *"Downloading Electron binary…"* once: it came from the local cache).
2. **Electron 33's `install.js` exits with code 0 without unzipping anything on Node 26.** It found the zip in the cache (`Cache hit`), then its old `extract-zip`/`yauzl` stopped silently. Old versions' *install tooling* can break on a new Node, before your app even runs. The script falls back to unzipping the cached zip itself (Windows `tar.exe`, by full path: Git Bash's GNU `tar` came first on PATH and read `C:` as a host name).

## Step 3: the real upgrade (checklist)
1. Read the **Breaking Changes** notes for every major between your version and the target (Electron's docs, `breaking-changes.md`), and the release notes. Note deprecated APIs you use.
2. On a branch: `npm install --save-dev electron@<new>` (+ `@electron/fuses`, `electron-builder` if needed). Commit the new lockfile.
3. `npx tsc -p electron/tsconfig.json`: Electron's TypeScript types mark removed/changed APIs, so the compiler finds many breaking changes for you. Another reason main is in TypeScript.
4. Native modules: rebuild or update (`electron:versions` tells you which).
5. Run **everything**: unit, E2E, performance/leak budgets, `ci:local`. Fix what fails.
6. Build the installer and run the **packaged** app (Phase 4): fuses, ASAR, signing, auto-update.
7. Roll out gradually: a beta channel or a staged rollout with Phase 4's auto-updater. Watch the logs and crash reports (Phase 5) of the first users.

## Make it routine: Dependabot (`ci/github-actions/dependabot.yml`)
A weekly pull request that bumps dependencies, with your CI running all tests on it. Electron gets **its own** PR (not grouped with others), so each major is reviewed and tested alone. Template only, like the workflow (lesson 04): it needs the repo on GitHub.

## 🧪 TRY IT
1. `npm run electron:versions -- ..\Phase_3`: which native modules would block an upgrade there?
2. `npm run try-electron -- 44.4.3`, then edit `perf-lab/main.js` to use an API that doesn't exist (e.g. `app.getMagic()`) and run it again. How fast do the tests tell you?
3. Find Electron 45's Chromium version in the app itself: DevTools console → `navigator.userAgent`. Does it match `electron:versions`?
4. Write your own upgrade checklist for your real project: which of steps 1–7 can a script do, and which need a person?
