# Lesson 05: Installers

**Goal:** know the installer formats, build the Windows ones, and see exactly what an install and uninstall does to a machine.

## Run
```powershell
npm run dist            # NSIS  → dist\packaging-lab-setup-1.0.0.exe   (~118 MB)
npm run dist:portable   # portable .exe                                (~107 MB)
npm run dist:zip        # plain zip of win-unpacked
npm run dist:msi        # MSI (downloads the WiX toolset the first time) (~123 MB)
npm run verify
```

## The formats
| Format | Platform | What it is | Auto-update (electron-updater) | Choose it when |
|---|---|---|---|---|
| **NSIS** `.exe` | Windows | Classic setup wizard or one-click installer | ✅ | **Default for Windows.** Consumer and most business apps |
| **MSI** | Windows | Windows Installer package | ❌ | IT departments deploy with Intune / Group Policy / SCCM and often *require* MSI |
| **portable** `.exe` | Windows | One exe that unpacks to a temp folder and runs. No install | ❌ | USB sticks, "can't install software" machines, quick demos |
| **zip** | any | win-unpacked zipped | ❌ | Manual distribution, CI artifacts |
| AppX / MSIX | Windows | Microsoft Store package | Store updates it | Publishing in the Microsoft Store |
| **DMG** (+ zip) | macOS | Drag-to-Applications disk image | ✅ (needs the zip, and a signed app) | Default for macOS |
| **AppImage** | Linux | One runnable file, any distro | ✅ | Default for Linux desktop users |
| deb / rpm | Linux | Debian/Ubuntu, Fedora/RHEL packages | ❌ (the system package manager updates) | Linux distributions, IT-managed machines |

**DMG needs a Mac and AppImage/deb need Linux** (or WSL/Docker) to build. The `mac:` and `linux:` sections in `electron-builder.yml` are there for reference; Phase 6 builds them in CI on matching runners.

## NSIS options in this lab
```yaml
nsis:
  oneClick: false                         # a wizard (true = installs instantly, no questions)
  perMachine: false                       # per-user: no admin/UAC prompt
  allowToChangeInstallationDirectory: true
  createDesktopShortcut: true
  createStartMenuShortcut: true
  runAfterFinish: true
  deleteAppDataOnUninstall: false
```

### Per-user vs per-machine
| | per-user (`perMachine: false`) | per-machine (`perMachine: true`) |
|---|---|---|
| Installs to | `%LOCALAPPDATA%\Programs\PackagingLab` | `C:\Program Files\Packaging Lab` |
| Admin rights (UAC prompt) | not needed | needed |
| Other Windows users | don't get it | get it |
| Auto-update | silent, no prompt | needs elevation (UAC) |
| Registry | `HKCU\...\Uninstall` | `HKLM\...\Uninstall` |

Per-user is the easiest for users and updates; that's why most Electron apps (VS Code's user setup, Slack, Discord) use it. Offices with locked-down PCs often want per-machine (or MSI).

`oneClick: true` + `perMachine: false` gives the smoothest install: double-click and the app opens. A wizard (`oneClick: false`) lets users pick the folder.

## What an install does: measured on this machine
Silent install (`/S`), the way IT departments and the auto-updater run it:
```powershell
.\dist\packaging-lab-setup-1.0.0.exe /S
```
| Created | Where |
|---|---|
| The app | `%LOCALAPPDATA%\Programs\PackagingLab\` (= win-unpacked + `Uninstall PackagingLab.exe`) |
| Start-menu shortcut | `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Packaging Lab.lnk` |
| Desktop shortcut | `Desktop\Packaging Lab.lnk` |
| "Apps & features" entry | `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\<GUID>`: DisplayName "Packaging Lab 1.0.0", Publisher "Electron Learner" |

And the uninstall:
```powershell
& "$env:LOCALAPPDATA\Programs\PackagingLab\Uninstall PackagingLab.exe" /S /currentuser
```
| After uninstall | |
|---|---|
| Program folder, shortcuts, registry entry | removed |
| `%APPDATA%\Packaging Lab` (userData) | **kept** (`deleteAppDataOnUninstall: false`), so a reinstall keeps settings. Usually what users want |
| `%LOCALAPPDATA%\packaging-lab-updater` | **kept**: the downloaded update installer (~118 MB) stays behind after using auto-update. Clean it up yourself, or accept it |

## Gotchas
- **A running app blocks uninstall and update.** Files in use can't be deleted. NSIS asks the user to close the app; silently it tries to close it. Apps that hide in the tray when you close the window (like the checkpoint app) keep running without the user knowing. When we uninstalled the checkpoint app right after force-closing it, `resources\app.asar` stayed behind, still locked.
- **SmartScreen.** Download the unsigned installer through a browser and run it: *"Windows protected your PC"*, then "More info" → "Run anyway". Lesson 06 explains why. (Files you built yourself don't carry the "downloaded from the internet" mark, so you may not see it locally.)
- **The installer contains a full copy of Electron.** ~118 MB per version, per download. That's normal for Electron. Differential updates (lesson 07) avoid downloading it all again.
- **`artifactName`**: we use `${name}-setup-${version}.${ext}` (no spaces), because the default `Packaging Lab Setup 1.0.0.exe` has spaces, which are awkward in URLs and scripts.

## 🧪 TRY IT
1. Install with the wizard (double-click `dist\packaging-lab-setup-1.0.0.exe`), choose a custom folder, and check "Apps & features". Run the app from the Start menu and compare section 1 with the dev run. Uninstall from "Apps & features".
2. Change to `oneClick: true`, rebuild, install. Feel the difference. Change it back.
3. Run the portable exe and look at section 1: where does it really run from? (Hint: `%TEMP%`.) Why can't it auto-update?
4. Open the MSI with `msiexec /i dist\packaging-lab-1.0.0.msi` and uninstall from "Apps & features". Compare with NSIS.
5. Set `deleteAppDataOnUninstall: true`, rebuild, install, use the app, uninstall. Is `%APPDATA%\Packaging Lab` gone?
