# Lesson 07: Auto-update with electron-updater

**Goal:** ship version 1.0.0, publish 1.0.1, and watch the installed app find, download and install it, using your own little update server.

## Run (the full cycle, about 10 minutes)
```powershell
# 1. Build both versions (same code, different version number)
npm run update:v1          # dist\update-v1\packaging-lab-setup-1.0.0.exe
npm run update:v2          # dist\update-v2\packaging-lab-setup-1.0.1.exe + latest.yml

# 2. Install 1.0.0 (wizard → Next → Install)
.\dist\update-v1\packaging-lab-setup-1.0.0.exe

# 3. In a SECOND terminal, publish 1.0.1 (leave it running)
npm run update:serve

# 4. In the installed app (title "Packaging Lab 1.0.0"), section 4:
#    1. Check  →  "version 1.0.1 is available"
#    2. Download → progress bar → "1.0.1 downloaded, ready to install"
#    3. Restart & install → the app closes, installs silently and reopens as 1.0.1
```
The server terminal shows the conversation:
```
10:51:25  200  GET /latest.yml  (0.0 MB)
10:51:29  200  GET /packaging-lab-setup-1.0.1.exe  (117.6 MB)
```
After the restart, section 1 says **1.0.1**, and section 3 (SQLite) still has your rows from 1.0.0. **The update replaced the program, not the user's data.**

Click **Check** again: *"Update for version 1.0.1 is not available (latest version: 1.0.1, downgrade is disallowed)"*.

## How it works
```
 Installed app 1.0.0                                Update server (any static host)
 ─────────────────────                              ──────────────────────────────
 resources\app-update.yml  ── url ──►  GET latest.yml
   provider: generic                      version: 1.0.1
   url: http://127.0.0.1:8765/            path: packaging-lab-setup-1.0.1.exe
                                          sha512: koJjo...
 1.0.1 > 1.0.0 (semver)?  yes → 'update-available'
 downloadUpdate()          ──────────►  GET packaging-lab-setup-1.0.1.exe
 sha512 matches latest.yml? yes → 'update-downloaded'
   (saved in %LOCALAPPDATA%\packaging-lab-updater\pending)
 quitAndInstall()  → app quits → installer runs silently (/S --updated) → new app starts
```
| File | Made by | Purpose |
|---|---|---|
| `resources\app-update.yml` | electron-builder, **inside the installed app** | Where to look for updates (from `publish:` in electron-builder.yml) |
| `latest.yml` | electron-builder, next to the installer | "The newest version is X; here's its file name, size, sha512" |
| `*.exe.blockmap` | electron-builder | Block checksums for **differential** downloads (only changed parts) |

`app-update.yml` is only written for **NSIS** builds. `--dir`, portable, zip and MSI can't auto-update (`npm run verify` tells you).

The code is in `src/updater.js`: about 60 lines including comments.

## Where to host updates
`publish:` in `electron-builder.yml` picks the provider:
| Provider | Setup | Good for |
|---|---|---|
| `generic` (this lab) | Any static web server or bucket. Upload the installer, blockmap and `latest.yml` | Company servers, S3/Azure Blob behind a CDN, full control |
| `github` | `GH_TOKEN` env var; `electron-builder --publish always` creates a GitHub Release with the files | Open-source and small projects. Free. Private repos need a token in the app (avoid) |
| `s3`, `spaces`, `keygen`, … | Credentials at build time | Cloud storage or licensing services |

**Order matters when you publish:** upload the installer and blockmap **first**, `latest.yml` **last**. Otherwise, for a moment, clients see a version whose file isn't there yet.

## Rules for production
- **Never block startup on updates.** Check in the background (`autoUpdater.checkForUpdatesAndNotify()` a few seconds after launch), and every few hours for apps that stay open.
- **Handle errors quietly.** Offline, server down, proxy: log it and try later. The app must work without the update server (TRY IT 1 in `updater.js`).
- **Let users choose when to restart** (as this lab does), or install on quit (`autoInstallOnAppQuit`, on by default). Forcing a restart mid-work loses data.
- **Signed apps only accept signed updates** from the same publisher (lesson 06: `publisherName` in `app-update.yml`). An unsigned 1.0.1 can't update a signed 1.0.0; electron-updater rejects it because it isn't signed by the application owner.
- **Roll out gradually**: add `stagingPercentage: 10` to `latest.yml` and only ~10% of users get it. Raise it when no crash reports come in.
- **Channels**: versions like `1.1.0-beta.1` and `autoUpdater.channel = 'beta'` give testers early builds.
- **Per-machine installs** need admin rights for each update (a UAC prompt). Another reason to prefer per-user.
- **macOS** auto-update requires a **signed** app and the `zip` target.

## Differential downloads
`npm run update:v2` also made `packaging-lab-setup-1.0.1.exe.blockmap`. With it, electron-updater compares blocks with the previous installer and downloads only what changed (often a few MB instead of ~118 MB). Our tiny server doesn't support HTTP Range requests, so `updater.js` sets `disableDifferentialDownload = true`. Real hosts (S3, GitHub, nginx) support it, so leave it on there.

## Clean up after the lesson
```powershell
# Uninstall from "Apps & features", or:
& "$env:LOCALAPPDATA\Programs\PackagingLab\Uninstall PackagingLab.exe" /S /currentuser
Remove-Item -Recurse "$env:LOCALAPPDATA\packaging-lab-updater"   # cached update (~118 MB)
Remove-Item -Recurse "$env:APPDATA\Packaging Lab"                # userData (optional)
```

## 🧪 TRY IT
1. The three TRY IT items at the bottom of `src/updater.js` (server down, broken sha512, skipping a version).
2. Add `stagingPercentage: 0` as the last line of `dist\update-v2\latest.yml`, restart the server, and check. Nobody gets the update. Try `100`.
3. Read `%LOCALAPPDATA%\packaging-lab-updater\` while an update is downloaded but not installed. Then click "Restart & install" and look again.
4. Write down what your real project needs: Where will you host updates? Who uploads them? Do IT departments control updates (then you may need MSI and *no* auto-update)?
