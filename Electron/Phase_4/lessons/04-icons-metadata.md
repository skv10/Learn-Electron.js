# Lesson 04: App icons and metadata

**Goal:** make the app look like a real product (icon, name, version, publisher) everywhere Windows shows it, and learn which values must never change.

## Run
```powershell
npm run icons     # (re)draws build\icon.png, 512×512
npm run pack
npm run verify    # "Metadata of PackagingLab.exe"
```
Then in Explorer: right-click `dist\win-unpacked\PackagingLab.exe` → **Properties → Details**.

## The icon
```yaml
directories:
  buildResources: build   # icons and installer images live here (NOT packed into the app)
win:
  icon: build/icon.png
```
- Supply **one big square PNG** (≥ 256×256; 512 or 1024 is better) with **transparent corners**. electron-builder makes the `.ico` (16…256 px in one file) for Windows and `.icns` for macOS.
- You can also supply your own `build/icon.ico`. Designers often hand-tune the 16 and 32 px versions, because a shrunk 512 px drawing gets blurry at 16 px.
- The icon goes into the .exe, the installer, the uninstaller, the shortcuts and "Apps & features".
- The **window/taskbar** icon at runtime comes from the exe. The **tray** icon is separate: you load it yourself (Phase 3 drew it in code; a real app ships `tray.ico` or `tray.png` + `tray@2x.png` in `extraResources`).

`build/` isn't inside app.asar. Pointing `<img src="../build/icon.png">` at it works in `npm start` but shows a broken image when packaged. If a page needs the logo, put a copy in `src/`.

## Where each value comes from
| Shown as | Comes from | This lab |
|---|---|---|
| Window title, Start menu, "Apps & features", **userData folder** | `productName` (package.json) | Packaging Lab |
| File names (`${name}-setup-...`), updater cache folder | `name` (package.json) | packaging-lab |
| **File version / Product version** in Details, `app.getVersion()`, update checks | `version` (package.json) | 1.0.0 |
| Description | `description` / `productName` | |
| Company / Publisher | `author` (package.json) | Electron Learner |
| Copyright | `copyright` (builder config) | Copyright © 2026 … |
| Trademarks | `win.legalTrademarks` | |
| The .exe file name | `win.executableName` | PackagingLab.exe |
| Taskbar grouping, notifications, uninstall key | `appId` | com.learnelectron.packaginglab |

`npm run verify` shows them all:
```
ProductName     : Packaging Lab
ProductVersion  : 1.0.0.0
FileVersion     : 1.0.0
CompanyName     : Electron Learner
LegalCopyright  : Copyright © 2026 Electron Learner
```

## Versions
- Use **semantic versioning**: `MAJOR.MINOR.PATCH` (1.4.2). The auto-updater (lesson 07) compares versions with semver, so `1.10.0` is newer than `1.9.0`, and `1.0.1-beta.1` is a pre-release.
- **Every release needs a higher version.** Same version = "no update available".
- Bump with `npm version patch` (also makes a git tag). The lab's `update:v2` script uses `-c.extraMetadata.version=1.0.1`, which overrides package.json for one build only. That's handy for experiments and CI build numbers.

## Values you must not change after release
| Value | What breaks if it changes |
|---|---|
| `appId` | Windows sees a **different app**: a second "Apps & features" entry, new taskbar group, notification settings lost. The updater may install side by side |
| `productName` | **userData moves** (`%APPDATA%\Packaging Lab` → `%APPDATA%\New Name`): users "lose" their settings and data unless you migrate them. The install folder and shortcuts change too |
| `name` | Updater cache folder and artifact names change (less serious) |

Pick them carefully before the first release. If you must rename, ship a migration: on startup, if the old userData exists and the new one doesn't, copy it over.

`app.setAppUserModelId(appId)` in `main.js`: the installer puts the appId on the Start-menu shortcut, and Windows uses it to group windows and show notifications. Setting it in code too makes `npm start` behave the same. Without it, a dev run's notifications are attributed to a generic Electron app ID instead of yours.

## 🧪 TRY IT
1. Change the colours in `scripts/make-icons.mjs`, run `npm run icons && npm run pack`. Explorer may still show the old icon: Windows caches icons. Rename the folder, or run `ie4uinit.exe -show`.
2. Change `version` to `1.2.3-beta.1` in package.json, `npm run pack`, and check Details and section 1. Change it back.
3. Change `productName` to "Packaging Lab 2", run `npm start`, click SQLite. Then change it back and click again. Where did the rows go? Look in `%APPDATA%`.
4. Look at another app's metadata: `(Get-Item "C:\Program Files\...\SomeApp.exe").VersionInfo | Format-List *`.
