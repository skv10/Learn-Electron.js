# Lesson 03: Native modules

**Goal:** understand why modules like SQLite need special care when packaging, and how to tell whether yours do.

## Run
```powershell
npm start      # section 3 → "Open DB and add a row"
npm run pack
.\dist\win-unpacked\PackagingLab.exe   # same button
```
Compare the **"Native file"** lines:
```
dev:       require() path : C:\...\Phase_4\node_modules\better-sqlite3\prebuilds\win32-x64.node
packaged:  require() path : ...\resources\app.asar\node_modules\better-sqlite3\prebuilds\win32-x64.node
           real file      : ...\resources\app.asar.unpacked\node_modules\better-sqlite3\prebuilds\win32-x64.node  (exists: true)
```

## What a native module is
Most npm packages are JavaScript. A **native module** includes compiled C/C++ code: a `.node` file, which is really a **Windows DLL**. Examples: `better-sqlite3`, `sqlite3`, `sharp`, `node-pty`, `serialport`, `keytar`, `@napi-rs/*`.

Two consequences for packaging:
1. **A DLL can't be loaded from inside an archive.** Windows needs a real file on disk. electron-builder automatically **unpacks** `.node` files to `app.asar.unpacked\` ("smartUnpack"), and Electron redirects the `require()` there. That's what the two lines above show.
2. **It must be compiled for the right runtime, OS and CPU.**

## The ABI problem
A `.node` file is built against a specific runtime's binary interface (ABI). On this machine:

| Runtime | Node version | `NODE_MODULE_VERSION` (ABI) | N-API version |
|---|---|---|---|
| Your terminal's `node` | 26.8.1 | **147** | 10 |
| Electron 45's built-in Node | 24.22.3 | **150** | 10 |

(`node -p process.versions.modules` and the same inside Electron.)

There are two kinds of native module:

| Kind | Built against | Works in both Node and Electron? |
|---|---|---|
| **NAN / V8 API** (older style) | one exact ABI (147 *or* 150) | ❌ needs a separate build for Electron |
| **N-API / node-addon-api** (modern) | the stable N-API (version 10) | ✅ the same file works in both |

A NAN module built for the wrong ABI fails with the error you'll meet sooner or later:
```
Error: The module '...\something.node'
was compiled against a different Node.js version using NODE_MODULE_VERSION 147.
This version of Node.js requires NODE_MODULE_VERSION 150.
Please try re-compiling or re-installing the module.
```
It means "built for your terminal's Node, but running in Electron". The fix is to **rebuild for Electron**.

## Rebuilding for Electron
| Tool | When |
|---|---|
| `electron-builder install-app-deps` | After `npm install`, so `npm start` works. Often a `"postinstall"` script |
| `@electron/rebuild` (`npx electron-rebuild`) | The same, standalone (Phase 3's `rebuild:native` script) |
| `npmRebuild: true` in electron-builder (the default) | Automatically while packaging |

All three need either **prebuilt binaries for Electron** to download, or a **C++ compiler**: on Windows, "Visual Studio Build Tools" with the *Desktop development with C++* workload, plus Python.

## Why this lab sets `npmRebuild: false`
While building this lab, `electron-builder install-app-deps` failed:
```
Error: Could not find any Visual Studio installation to use
⨯ node-gyp failed to rebuild '...\node_modules\better-sqlite3'
```
`better-sqlite3` 13 is **N-API** and ships **prebuilt binaries** (`prebuilds\win32-x64.node`, plus 7 other platforms) that already work in Electron. A rebuild isn't needed, but `@electron/rebuild` saw its `binding.gyp` and tried to compile anyway. So:
```yaml
npmRebuild: false   # this module is N-API + prebuilt; rebuilding needs VS C++ tools
```
**For your project:** check each native dependency. N-API with prebuilds → no rebuild needed. NAN → keep `npmRebuild: true` and install the C++ build tools (on the build machine and in CI).

Related trap: npm 11 asked to approve `better-sqlite3`'s install script (`node-gyp rebuild`). Approving it makes `npm install` **fail** on a machine without Visual Studio, for nothing. We **denied** it (`"allowScripts"` in package.json).

## Platform and CPU
A `.node` file is also tied to an **OS and CPU**: `win32-x64.node` doesn't load on Windows ARM (`win32-arm64`) or macOS. Consequences:
- You build **per platform/arch**: `electron-builder --win --x64`, `--arm64`.
- Prebuilt packages ship *all* platforms. We exclude the non-Windows ones (`files` in `electron-builder.yml`), saving ~16 MB.
- macOS/Linux builds of a native module need a Mac or Linux machine (Phase 6: CI).

## Where native modules may run
| Process | Can load native modules? |
|---|---|
| **Main** | ✅ (where they belong, as in this lab) |
| **Preload** with `sandbox: true` | ❌ a sandboxed preload can only `require('electron')` |
| **Renderer** | ❌ (no Node at all with `nodeIntegration: false`) |

So keep SQLite and friends in main and reach them with IPC, as in Phase 3 exercise 06.

## 🧪 TRY IT
1. Set `npmRebuild: true` and run `npm run pack`. Read the error: that's what a missing C++ toolchain looks like. Set it back.
2. In section 3 of the packaged app, note the `real file` path. Open it in Explorer (button "Open resources"). Then try renaming `app.asar.unpacked` while the app is running.
3. Check whether a package is native: does it have a `binding.gyp`, a `prebuilds/` folder or `.node` files? Is `node-addon-api` in its dependencies (N-API) or `nan` (NAN)? Try it on the dependencies of your real project.
4. `npm view better-sqlite3 dependencies`: find `node-addon-api`. It's only needed for compiling. Add `"!node_modules/node-addon-api/**"` to `files`, repack, and check SQLite still works (≈400 KB less).
