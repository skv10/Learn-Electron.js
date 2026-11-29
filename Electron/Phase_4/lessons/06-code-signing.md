# Lesson 06: Code signing

**Goal:** understand what signing proves, why unsigned apps get warnings, practise the mechanics with a test certificate, and know what a real setup needs.

> You can't make Windows *trust* your app in this lesson. That takes a certificate from a Certificate Authority, which costs money and verifies your identity. You **can** learn everything that happens around it.

## Run
```powershell
npm run sign:cert      # creates certs\test-cert.pfx (self-signed, password phase4-test)
npm run dist:signed    # builds dist\signed\ and checks every signature
npm run verify -- dist\signed
```
Output:
```
File                                Status Signer                          Timestamped
packaging-lab-setup-1.0.0.exe UnknownError CN=Electron Learner (TEST ONLY)        True
PackagingLab.exe              UnknownError CN=Electron Learner (TEST ONLY)        True
```
`UnknownError` means *signed correctly, by a certificate Windows doesn't trust*. Unsigned files say `NotSigned`; a real certificate says `Valid`. Right-click the installer → Properties → **Digital Signatures** tab to see the same in Explorer.

## What a signature proves
A code signature is a cryptographic stamp on the exe that says:
1. **Who** made it: the publisher name, verified by a Certificate Authority (CA).
2. **Unchanged**: if one byte changes after signing, the signature breaks.

Windows uses it in several places:
| Where | Unsigned | Signed (trusted cert) |
|---|---|---|
| **SmartScreen** on downloaded files | Blue "Windows protected your PC", Publisher: *Unknown* | Shows your name. Warnings drop as your certificate builds a download **reputation** |
| **UAC prompt** (per-machine install) | Yellow, "Unknown publisher" | Blue, your name |
| **Antivirus** | Scanned more suspiciously, more false positives | Fewer false positives |
| **Company policies** (AppLocker, WDAC) | Often blocked | Can be allowed by publisher |
| **electron-updater** (lesson 07) | No publisher check | Checks that each update is signed by **the same publisher** |

## What electron-builder does
It signs **every executable it produces**: `PackagingLab.exe`, `elevate.exe`, the uninstaller, then the installer itself (see the `signing … file=` lines in the build log). Each signature gets a **timestamp** from a timestamp server.

**Why the timestamp matters:** certificates expire (1–3 years). A timestamped signature says "this was signed while the certificate was valid", so the file **stays valid after the certificate expires**. Without a timestamp, every app you ever shipped turns "invalid" on the expiry date.

### Configuration: secrets stay out of the repo
`scripts/build-signed.mjs` sets two environment variables:
```
CSC_LINK          = path to the .pfx (or its base64 content)
CSC_KEY_PASSWORD  = its password
```
Not in `electron-builder.yml`, and **`certs/` is in .gitignore**. In CI these come from encrypted secrets. A leaked signing key lets anyone ship malware under your name.

### Something else changed: look at `app-update.yml`
```yaml
# dist\signed\win-unpacked\resources\app-update.yml
provider: generic
url: http://127.0.0.1:8765/
publisherName:
  - Electron Learner (TEST ONLY)
```
Signing added `publisherName`. From now on, **electron-updater refuses updates that aren't signed by this publisher**. That protects users from a hacked update server, but it also means: **once you ship signed, every update must be signed with a certificate with the same name.** Plan certificate renewals early.

## Real certificates today (Windows)
| Option | Notes |
|---|---|
| **OV** (Organization Validation) certificate from a CA (DigiCert, Sectigo, SSL.com, …) | CA verifies your company. Since June 2023, industry rules require the private key to live in **hardware**: a USB token or a cloud HSM. So you can no longer just download a `.pfx`, and CI signing uses the CA's cloud signing service or a cloud key vault |
| **EV** (Extended Validation) | Stricter checks, more expensive. It used to remove SmartScreen warnings immediately; Microsoft has since said EV no longer gets special treatment, so reputation builds as for OV |
| **Microsoft's cloud signing service** (launched as *Trusted Signing*, Azure) | Microsoft verifies you and holds the key; you sign through Azure. Usually much cheaper than a CA certificate. Check current eligibility rules. electron-builder supports it via `win.azureSignOptions` |
| **Your company's own CA** | Only for apps used inside a company whose PCs trust that CA (IT pushes the root certificate) |

**SmartScreen reputation** is earned per certificate (and per file) as people download and run your app without problems. A brand-new certificate may still show warnings for a while.

## macOS (for reference)
- An **Apple Developer Program** membership gives you a *Developer ID Application* certificate.
- Apps must also be **notarized**: uploaded to Apple, scanned, then "stapled". electron-builder does this (`mac.notarize`, `hardenedRuntime: true`). It needs a Mac.
- Without both, Gatekeeper refuses to open a downloaded app ("cannot be opened because Apple cannot check it for malicious software"). On macOS, signing isn't optional for anything you distribute.

## Clean up
The script removed the certificate from your certificate store straight after exporting it. Only `certs\test-cert.pfx` remains. Delete the `certs\` folder when you're done.

## 🧪 TRY IT
1. Right-click `dist\signed\packaging-lab-setup-1.0.0.exe` → Properties → Digital Signatures → Details → View Certificate. Why does Windows say it can't verify it?
2. Compare with a real app: `Get-AuthenticodeSignature "C:\Program Files\Microsoft VS Code\Code.exe" | Format-List *` (or `%LOCALAPPDATA%\Programs\Microsoft VS Code\Code.exe`). Who signed it, and which CA vouched for them?
3. Copy `dist\signed\packaging-lab-setup-1.0.0.exe`, open the copy in a hex editor (or use a small Node script) and change one byte near the middle. `Get-AuthenticodeSignature` now says `HashMismatch`.
4. Think about it: after `npm run dist:signed`, could the **unsigned** `dist\update-v2` installer update a signed install? (Answer in lesson 07.)
