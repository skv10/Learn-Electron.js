# Lesson 02: ASAR, asarUnpack, extraResources (and fuses)

**Goal:** know where every file of your app ends up, which code can read it, and how to keep files *outside* the archive when you must.

## Run
```powershell
npm start              # section 2 → "Run ASAR tests": everything passes
npm run pack
.\dist\win-unpacked\PackagingLab.exe   # run the tests again: 2 fail
npm run asar:list      # look inside app.asar
```

## What an ASAR is
`app.asar` is **one file containing all your app files**: a JSON header (names, sizes, offsets, hashes), then the file contents glued together. Think of a `.zip` without compression.

Why bother?
- **Speed and robustness**: one big file instead of thousands of small ones. Windows (and antivirus scanners) handle `node_modules`' thousands of small files slowly, and long paths can break.
- **Integrity**: with the fuse below, Electron can refuse to run a modified archive.

What it is **not**: encryption or protection. `npm run asar:list` prints your `main.js` back out. Anyone can run `npx @electron/asar extract app.asar out`. **Never ship secrets** (API keys, passwords, private URLs) in an Electron app.

## The test results explained
| Test | dev | packaged | Why |
|---|---|---|---|
| Node `fs` reads a file inside app.asar | ✅ | ✅ | Electron **patches `fs`** so paths *into* app.asar work for your code: `readFileSync`, `readdir`, `stat`, `require` |
| `cmd.exe` reads the same file | ✅ | ❌ | Other programs use the real Windows file system, where `app.asar\src\data\inside.txt` doesn't exist. `app.asar` is a file, not a folder |
| `cmd.exe` reads an **asarUnpack** file | ✅ | ✅ | `asarUnpack` puts a real copy in `app.asar.unpacked\` |
| fs / cmd read **extraResources** | ✅ | ✅ | Plain files in `resources\extra\` |
| Write inside the app folder | ✅ | ❌ | app.asar is **read-only**. Even without asar, `C:\Program Files` is read-only for per-machine installs |
| Write to `userData` | ✅ | ✅ | The right place for anything your app writes |

**"Works in dev, fails packaged"** is the main packaging bug. Run your app packaged early and often.

## Three places a file can go
```yaml
files:            # → INSIDE resources\app.asar. Your code, read by your code.
  - src/**/*

asarUnpack:       # → listed in app.asar AND a real copy in resources\app.asar.unpacked\
  - src/data/unpacked/**

extraResources:   # → resources\extra\ (outside app.asar, normal files)
  - from: extra
    to: extra
```
| Use | For |
|---|---|
| `files` (in the asar) | JS, HTML, CSS, JSON your code reads. The default |
| `asarUnpack` | Files that live with your code but **another program** opens: a `.exe` you spawn, a `.dll`, a config for an external tool. Native `.node` modules are unpacked automatically |
| `extraResources` | Big or separate assets: sample data, templates, licences, helper binaries, things users or IT might replace |
| `extraFiles` (not used here) | Next to the **.exe** instead of in `resources\`. Rarely needed (some DLLs must sit beside the exe) |

### Finding them at runtime: the most important code in this lesson
```js
// extraResources
const extra = app.isPackaged
  ? path.join(process.resourcesPath, 'extra')   // packaged: ...\resources\extra
  : path.join(app.getAppPath(), 'extra');       // dev: the source folder

// asarUnpack: Node can use the normal path; OTHER programs need the .unpacked one
const forOtherPrograms = p.replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);
```
See `paths()` and `realPathForOtherPrograms()` in `src/main.js`.

## Fuses: locking down the packaged exe
Fuses are on/off switches **inside `PackagingLab.exe`**. electron-builder flips them while packaging (`electronFuses` in the config). They can't be changed at runtime, only by rewriting the exe, which breaks its signature (lesson 06).

| Fuse | Our setting | Stops |
|---|---|---|
| `runAsNode` | off | `ELECTRON_RUN_AS_NODE=1 PackagingLab.exe evil.js` turning your signed exe into a Node runtime |
| `enableNodeOptionsEnvironmentVariable` | off | `NODE_OPTIONS=--require evil.js` injecting code |
| `enableNodeCliInspectArguments` | off | `--inspect` attaching a debugger to the installed app |
| `onlyLoadAppFromAsar` | on | someone dropping a `resources\app\` folder that gets loaded instead |
| `enableEmbeddedAsarIntegrityValidation` | on | a modified `app.asar` running |
| `enableCookieEncryption` | on | cookies stored in plain text |

See them: `npm run verify` (last section).

**Watch the integrity check work:**
```powershell
npm run pack
npm run tamper-test
```
It changes **one letter in a comment** of `main.js` inside a copy of app.asar, then starts it:
```
ASAR Integrity Violation: got a hash mismatch (... vs ...)
exit code: 1
```

> Turning off `enableNodeCliInspectArguments` also blocks *you* from attaching VS Code to the installed app. Debug with `npm start`, or use a separate build config with the fuse on. Chromium's `--remote-debugging-port` (renderer DevTools) still works; it isn't a Node flag.

## Compare: no ASAR
```powershell
npm run pack:no-asar
.\dist\no-asar\win-unpacked\PackagingLab.exe
```
`resources\app\` is now a normal folder and every test passes. It's simpler, but slower to install and scan, there's no integrity check, and anyone can edit your JS in Notepad. electron-builder warns: *"asar usage is disabled — this is strongly not recommended"*. The script also turns off `onlyLoadAppFromAsar`, or the app would refuse to start.

## Gotcha found while building this: platform `files` lists
We first excluded the non-Windows SQLite binaries like this:
```yaml
win:
  files:
    - "!node_modules/better-sqlite3/prebuilds/{darwin,linux,linuxmusl}-*.node"
```
The exclusion worked, but `scripts/` and `extra/` suddenly appeared **inside** app.asar. A platform `files` list with **only `!` patterns gets an implicit `**/*`** added, so it included the whole project again. The fix was to put the exclusion in the root `files` list. **After any change to `files`, run `npm run asar:list`.**

## 🧪 TRY IT
1. The three TRY IT items at the bottom of `src/main.js`.
2. Add `extra/**` to `files` (so it's packed twice: inside the asar and as extraResources). Repack and use `npm run asar:list` to find the duplicate. Remove it.
3. Set `enableEmbeddedAsarIntegrityValidation: false`, run `npm run pack` and `npm run tamper-test`. Now the tampered app starts. Put it back.
4. Run `npx @electron/asar extract dist\win-unpacked\resources\app.asar %TEMP%\peek` and open the folder. That's what anyone can do with your app.
