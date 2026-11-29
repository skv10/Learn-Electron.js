# Phase 4: Packaging & Distribution (Practical)

One small app, the **Packaging Lab**, that you package in different ways. It reports facts about itself (packaged or not, where its files are, what it can read and write), so you **see** what each packaging choice changes. Then the **checkpoint** packages the real Angular app from Phase 3 into an installer.

**For each lesson:** read `lessons/NN-*.md` → run the commands → compare the app's sections between `npm start` and the packaged build → do the 🧪 TRY IT tasks.

## Tool choice: electron-builder
The plan says to pick **electron-builder** or **Electron Forge**. This phase uses **electron-builder**:

| | electron-builder | Electron Forge |
|---|---|---|
| Maintained by | Community (very widely used) | The Electron team |
| Config | One `electron-builder.yml` | `forge.config.js` with "makers" and plugins |
| Windows installers | NSIS, MSI, portable, AppX, Squirrel | Squirrel.Windows (default), WiX MSI, AppX |
| Auto-update | **`electron-updater`**: works with any static server, GitHub, S3 | Squirrel-based `autoUpdater` + update.electronjs.org (public GitHub only) or your own server |
| Fits an existing Angular project | Easy: point it at the build output | Forge prefers to own the build (webpack/Vite plugins) |

Both are fine. electron-builder fits an existing Angular project and works with `electron-updater`, so it's the usual choice there. Everything about ASAR, native modules, signing and installers carries over to Forge.

## Setup
```powershell
cd C:\Learn_electron\Electron\Phase_4
npm install
npm start          # the lab in dev mode (the first run downloads Electron)
```
The first `npm run pack` also downloads Electron for packaging, the NSIS and icon tools, and later the WiX toolset (MSI). That's a few hundred MB in total, cached in `%LOCALAPPDATA%\electron\Cache` and `%LOCALAPPDATA%\electron-builder\Cache`.

## Lessons
| # | Lesson | Run | You learn |
|---|---|---|---|
| 01 | [First package](lessons/01-first-package.md) | `npm run pack` | What electron-builder does; every file in `win-unpacked\`; **`dependencies` vs `devDependencies`** decides what ships; the `files` list |
| 02 | [ASAR](lessons/02-asar.md) | `npm run asar:list`, `tamper-test`, `pack:no-asar` | What works inside `app.asar` and what doesn't; **asarUnpack** and **extraResources**; finding files with `process.resourcesPath`; ASAR isn't encryption; **fuses** + integrity check |
| 03 | [Native modules](lessons/03-native-modules.md) | section 3 of the app | `.node` = DLL; ABI (147 vs 150) vs **N-API**; `@electron/rebuild` / `npmRebuild`; auto-unpacking; per-platform binaries |
| 04 | [Icons & metadata](lessons/04-icons-metadata.md) | `npm run icons`, `verify` | One PNG → `.ico`; where name, version and publisher come from; **values you must never change** (`appId`, `productName`) |
| 05 | [Installers](lessons/05-installers.md) | `dist`, `dist:portable`, `dist:msi` | NSIS vs MSI vs portable (DMG/AppImage for reference); per-user vs per-machine; exactly what install and uninstall change |
| 06 | [Code signing](lessons/06-code-signing.md) | `sign:cert`, `dist:signed` | What a signature proves; SmartScreen; timestamps; secrets in env vars; signing changes the updater (`publisherName`); real certificate options |
| 07 | [Auto-update](lessons/07-auto-update.md) | `update:v1`, `update:v2`, `update:serve` | A full 1.0.0 → 1.0.1 update from a local server; `latest.yml`, sha512, blockmaps; hosting; production rules |
| ✅ | [Checkpoint](lessons/08-checkpoint.md) | `npm run checkpoint:dist` | The Phase 3 Angular app as **Angular Desk** setup.exe, plus the clean-machine checklist |

## Layout
```
Phase_4/
├── electron-builder.yml     ← ALL packaging config, commented line by line
├── package.json             ← name / productName / version / author + the scripts
├── src/                     ← the lab app (main.js, updater.js, preload.js, index.html, renderer.js)
│   └── data/                ← files for the ASAR tests (inside.txt, unpacked/)
├── extra/                   ← copied as extraResources (outside the asar)
├── build/icon.png           ← made by `npm run icons`; buildResources are NOT packed into the app
├── scripts/                 ← helpers: icons, asar inspector, tamper test, verify, signing, update server
├── lessons/                 ← 01–08, read these
├── checkpoint-angular/      ← the Angular app, packaged (own package.json and node_modules)
├── dist/                    ← build output (git-ignored)
└── certs/                   ← test certificate from lesson 06 (git-ignored)
```

## All commands
| Command | Does |
|---|---|
| `npm start` | Run the lab from source |
| `npm run pack` | Package to `dist\win-unpacked\` (no installer) |
| `npm run pack:no-asar` | Same, without ASAR → `dist\no-asar\` |
| `npm run asar:list` | What's inside `app.asar`, size per package, and your source read back out |
| `npm run tamper-test` | Modify one byte in app.asar and watch the integrity fuse refuse to start |
| `npm run icons` | Redraw `build\icon.png` |
| `npm run dist` / `dist:portable` / `dist:zip` / `dist:msi` | Installers in `dist\` |
| `npm run verify [-- <folder>]` | Artifacts, exe metadata, signatures, sizes, fuses |
| `npm run sign:cert` → `npm run dist:signed` | Test certificate → signed installer in `dist\signed\` |
| `npm run update:v1` / `update:v2` / `update:serve` | Auto-update lesson |
| `npm run checkpoint:dist` | Build the Angular Desk installer |

## Gotchas found while building this phase
All of these happened for real on this machine (Windows 11 Home, Node 26, Electron 45.5, electron-builder 26.18):

1. **`better-sqlite3` 13 needs no rebuild, but the tools try anyway.** It's N-API with prebuilt binaries for 8 platforms. `electron-builder install-app-deps` and the default `npmRebuild: true` still ran `node-gyp` and failed: *"Could not find any Visual Studio installation to use"*. Fix: `npmRebuild: false`, and **deny** its install script in npm 11's `allowScripts`. (Lesson 03)
2. **A platform `files:` list with only `!exclusions` re-includes everything.** `win.files: ["!…"]` quietly packed `scripts/` and `extra/` into the app. Put exclusions in the root `files` list and check with `npm run asar:list`. (Lesson 02)
3. **The whole native package gets unpacked**, including ~10 MB of C source code and 6 other platforms' binaries. Excluding them cut `app.asar.unpacked` from ~25 MB to ~4 MB. (Lesson 03)
4. **Angular in `dependencies` ships twice**: 17.6 MB / 4,236 files in app.asar instead of 0.35 MB / 12 files. (Lessons 01, 08)
5. **Angular's `dist/` and electron-builder's default `dist/` collide.** The checkpoint uses `directories.output: release`. (Lesson 08)
6. **There's no top-level `zip:` options block** in electron-builder 26 (*"configuration has an unknown property 'zip'"*), unlike `nsis:`, `portable:` and `msi:`. The zip target uses the root `artifactName`.
7. **`app-update.yml` is only written for NSIS builds.** A `--dir`, portable, zip or MSI build has no auto-update, and the lab tells you so instead of failing mysteriously. (Lesson 07)
8. **Signing adds `publisherName` to `app-update.yml`.** From then on, only updates signed by that publisher install. (Lessons 06, 07)
9. **The updater's download cache survives uninstall**: `%LOCALAPPDATA%\packaging-lab-updater\installer.exe`, 118 MB. (Lesson 05)
10. **Uninstalling right after force-closing the app left `resources\app.asar` behind**, still locked. Close the app properly (quit from the tray!) before uninstalling or updating. (Lesson 05)
11. **`enableNodeCliInspectArguments: false` blocks debugging tools that use `--inspect`** (VS Code, Playwright's `_electron.launch`) on the packaged app. `--remote-debugging-port` still works for the renderer. (Lesson 02)
12. **Electron's binary downloads on the first `electron` run**, not during `npm install` (same as Phase 3). Tools that start `electron.exe` directly fail until `npm start` has run once.

## Cleaning up
```powershell
Remove-Item -Recurse dist, certs                                     # build output + test certificate
Remove-Item -Recurse "$env:APPDATA\Packaging Lab", "$env:APPDATA\Angular Desk"   # userData
Remove-Item -Recurse "$env:LOCALAPPDATA\packaging-lab-updater"       # if you did lesson 07
# installed apps: uninstall "Packaging Lab" / "Angular Desk" from Apps & features
```

✅ **Phase 4 checkpoint:** *"Produce a Windows `.exe` installer, install it on a clean machine, and confirm it works."* → [`lessons/08-checkpoint.md`](lessons/08-checkpoint.md)
