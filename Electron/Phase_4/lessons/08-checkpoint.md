# Lesson 08: ✅ Checkpoint

> *"Produce a Windows `.exe` installer, install it on a clean machine, and confirm it works."*

The app is the **Phase 3 checkpoint** (Angular 22 + Electron: menu, tray, save to disk), copied to `checkpoint-angular\` and made ready to ship as **Angular Desk**.

## Build the installer
```powershell
cd C:\Learn_electron\Electron\Phase_4\checkpoint-angular
npm install
npm run dist        # ng build → tsc → electron-builder
# → release\angular-desk-setup-1.0.0.exe  (~116 MB)
```

## What had to change to package it
| Change | Where | Why |
|---|---|---|
| `productName`, `version: 1.0.0`, `author`, `license` | package.json | Name, Details tab, userData folder (`%APPDATA%\Angular Desk`), publisher in "Apps & features" |
| **All Angular packages moved to `devDependencies`** | package.json | `ng build` already bundles them. In `dependencies`, electron-builder shipped them again: app.asar went from **17.6 MB / 4,236 files** to **0.35 MB / 12 files** |
| `electron-builder.yml` | new | `files` = only build output (`dist/phase-4-checkpoint/browser`, `dist-electron`), no `.map` files, fuses, NSIS options |
| `directories.output: release` | electron-builder.yml | Angular already uses `dist/` |
| `pack` and `dist` scripts run `npm run build` first | package.json | So you never package stale Angular output |
| Window title and Help → About show name + version | `electron/main.ts`, `electron/menu.ts` | `app.getName()` / `app.getVersion()` from package.json |
| Angular project renamed `phase-4-checkpoint` | angular.json, `DIST_DIR` in main.ts | Output folder name. Both must match |
| `build/icon.png` | new | The installer and exe icon |

Search the code for **`PHASE 4`**.

Things that **didn't** need changing, thanks to Phases 2 and 3: relative `baseHref` + hash routing (works under `file://` from inside `app.asar`), every file written to `userData` or a user-chosen path (never the app folder), and the main process using only `electron` and Node built-ins (no runtime npm packages at all).

## Tested on this machine (installed with `/S`, driven by a script)
- Installed to `%LOCALAPPDATA%\Programs\AngularDesk`. "Apps & features": *Angular Desk 1.0.0*, publisher *Electron Learner*
- Loads from `file:///…/resources/app.asar/dist/phase-4-checkpoint/browser/index.html#/`
- All 6 pages open. **Ctrl+R on `#/routing` reloads the same page** (hash routing). No console errors
- `window.electronAPI` works (IPC through the preload in the asar)
- Uninstall removes the program, shortcuts and registry entry

Not tested by the script (do these by hand): native menu clicks, the tray icon, the Save dialog, close-to-tray.

## "On a clean machine"
Your dev PC hides problems: Node, npm, Visual Studio runtimes, `node_modules`, environment variables, and leftover `%APPDATA%` folders from dev runs. A clean machine has none of those. **Windows 11 Home has no Windows Sandbox**, so choose one:

| Option | How clean? | Effort |
|---|---|---|
| **Another PC / a colleague's laptop** | Best | Copy the installer on a USB stick or share it |
| **A virtual machine** (VirtualBox or VMware Workstation; free Windows evaluation images from Microsoft) | Very good, and you can reset it | 1 hour setup, then reusable. Good for testing every release |
| **A new local Windows user account** (Settings → Accounts → Other users) | Partly: no userData, shortcuts or per-user install; but machine-wide installs (Node in `C:\Program Files`, VC++ runtimes) are still there | 5 minutes |
| Windows Sandbox | Ideal | Needs Windows Pro/Enterprise |

### Checklist
Copy `release\angular-desk-setup-1.0.0.exe` (one file, nothing else) to the clean machine, then:

1. [ ] **Download warning**: if it came from a browser or chat app, SmartScreen shows "Windows protected your PC" (unsigned, lesson 06). "More info" → "Run anyway". Note it for your team: you'll need signing.
2. [ ] **Installer**: wizard shows the icon and name; choose a folder; desktop and Start-menu shortcuts appear.
3. [ ] **First start**: the window opens with title *Angular Desk 1.0.0 [file]*, sidebar says *Phase 4 checkpoint · packaged*, page 1 says *Running in Electron*.
4. [ ] **Every page** opens; **Ctrl+R** on a page other than the first stays on that page.
5. [ ] **Menu**: Help → About shows *Angular Desk 1.0.0* and *Installed (packaged) build*.
6. [ ] **Save to disk**: Page 6 → type text → Ctrl+S → save to Documents → open the file in Notepad.
7. [ ] **Tray**: close the window with ✕ → it hides to the tray → click the tray icon → it comes back. Quit from the tray.
8. [ ] **userData**: `%APPDATA%\Angular Desk` exists after use.
9. [ ] **Restart the PC**, start from the Start menu: still works.
10. [ ] **Uninstall** from "Apps & features" while the app is **closed** (quit from the tray!). The program folder and shortcuts are gone.
11. [ ] **Install again**: is your data still there? (It should be. userData is kept.)

Anything that fails on the clean machine but works on yours is a packaging bug: a file outside `files`, a path that only exists in dev, a missing runtime. Debug it with Ctrl+Shift+I in the installed app (DevTools stays enabled in this checkpoint), or with `--remote-debugging-port`.

## 🧪 TRY IT
1. Turn off DevTools for the installed build: `devTools: !app.isPackaged` in `createWindow()` (main.ts). Rebuild, install, and check that Ctrl+Shift+I does nothing.
2. Add the lab's `publish:` section and `electron-updater` to this app and update Angular Desk from 1.0.0 to 1.0.1 like in lesson 07. Which package moves to `dependencies`, and why is that one correct?
3. Package your **real** project the same way: go through the "What had to change" table row by row.
