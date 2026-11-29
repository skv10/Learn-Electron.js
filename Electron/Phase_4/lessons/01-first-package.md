# Lesson 01: Your first package

**Goal:** turn `npm start` into a folder with an `.exe` that runs on its own, and understand everything in that folder.

## Run
```powershell
cd C:\Learn_electron\Electron\Phase_4
npm start                          # 1. dev: run from source first, note what section 1 says
npm run pack                       # 2. package WITHOUT an installer (≈ 1 min the first time)
.\dist\win-unpacked\PackagingLab.exe   # 3. run the packaged copy
```
Put the two windows side by side and compare **section 1 · Where am I running?**

| Row | `npm start` | `win-unpacked\PackagingLab.exe` |
|---|---|---|
| `app.isPackaged` | `false` | `true` |
| `app.getPath('exe')` | `node_modules\electron\dist\electron.exe` | `dist\win-unpacked\PackagingLab.exe` |
| `app.getAppPath()` | `C:\...\Phase_4` | `...\resources\app.asar` |
| `__dirname` | `C:\...\Phase_4\src` | `...\resources\app.asar\src` |
| `process.resourcesPath` | `node_modules\electron\dist\resources` | `dist\win-unpacked\resources` |
| `userData` | `%APPDATA%\Packaging Lab` | **the same** |

The last row matters: dev and packaged builds share one `userData` folder, because it's named after `productName`. That's why the SQLite button in section 3 shows rows from *both* runs.

## What `electron-builder --dir` did
1. **Downloaded a clean Electron** for Windows x64 (the version in your `node_modules/electron`) and unzipped it to `dist\win-unpacked\`.
2. **Renamed `electron.exe`** to `PackagingLab.exe` (`win.executableName`).
3. **Collected your app**: the `files` patterns from `electron-builder.yml` plus your production `dependencies` (never `devDependencies`), and packed them into `resources\app.asar` (lesson 02).
4. **Edited the .exe**: icon, version and company name (lesson 04), and flipped the security **fuses** (lesson 02).
5. **Skipped signing** ("no code signing certificate configured", lesson 06).

`--dir` stops there. Without it you also get an installer (lesson 05).

## What's in `dist\win-unpacked\`
| File | What it is |
|---|---|
| `PackagingLab.exe` | Electron itself (Chromium + Node), renamed, with your icon and metadata. ~240 MB of the ~360 MB total |
| `resources\app.asar` | **Your app**: src + node_modules. Only ~1.5 MB |
| `resources\app.asar.unpacked\` | Files that must stay real files (native `.node` modules, `asarUnpack`) |
| `resources\extra\` | Your `extraResources` |
| `*.pak`, `icudtl.dat`, `v8_context_snapshot.bin`, `snapshot_blob.bin` | Chromium resources, ICU data and V8 startup snapshots |
| `locales\` | Chromium's UI translations (`electronLanguages` can trim these) |
| `ffmpeg.dll`, `d3dcompiler_47.dll`, `vk_swiftshader.dll`, `vulkan-1.dll`, `dxcompiler.dll` | Media and graphics libraries |
| `LICENSE.electron.txt`, `LICENSES.chromium.html` | Licences you must ship |

**About 99% of the size is Electron, not you.** A "hello world" Electron app is already ~100 MB as an installer. You can't shrink that much; you can only avoid adding to it.

## `dependencies` vs `devDependencies` decides what ships
electron-builder copies **every package in `dependencies`** (and their dependencies) into `app.asar`. Ask of each one: *"Does the main process or preload `require()` this at runtime?"*

| Package | Where | Why |
|---|---|---|
| `better-sqlite3`, `electron-updater` | `dependencies` | main.js `require()`s them |
| `electron`, `electron-builder`, `@electron/asar` | `devDependencies` | build tools. `electron` in `dependencies` is even an error |
| Angular, RxJS, zone.js (Angular app) | `devDependencies` | `ng build` already bundled them into `main-*.js` |

The checkpoint (lesson 08) measured this: with Angular in `dependencies`, app.asar was **17.6 MB / 4,236 files**. In `devDependencies` it's **0.35 MB / 12 files**, with identical behaviour.

Run `npm run asar:list` to see what's in yours.

## The `files` list
```yaml
files:
  - src/**/*
  - package.json
  - "!**/*.map"
```
- Without a `files` list, electron-builder packs **the whole project folder** (minus some defaults). That includes scripts, docs and test data, so always write one.
- `package.json` is required: Electron reads `main` from it, and `name`/`productName`/`version` too.
- Patterns starting with `!` exclude. They apply inside `node_modules` too (see lesson 03).

## 🧪 TRY IT
1. Remove the `files:` section, run `npm run pack`, then `npm run asar:list`. What got packed now (look for `scripts/`, `lessons/`, `build/`)? Put it back.
2. Move `better-sqlite3` from `dependencies` to `devDependencies` (edit package.json, don't reinstall), repack, run the exe, click section 3. Read the error: this is the most common packaging bug. Put it back.
3. In `npm start`, open DevTools (Ctrl+Shift+I) and type `location.href`. Do the same in the packaged app. Why does the packaged one contain `app.asar`?
4. Delete `dist\` and run `npm run pack` again. Faster this time? electron-builder caches the Electron zip in `%LOCALAPPDATA%\electron\Cache`.
