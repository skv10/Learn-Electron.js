# =============================================================
# Checks a build: what was produced, what's inside, how it's configured.
# Run: npm run verify                     (checks dist\)
#      npm run verify -- dist\signed      (checks another output folder)
#
# Run it after every packaging change. It answers the questions you'd
# otherwise click through Explorer for: Is the version right? Is the icon
# and metadata in the exe? Is it signed? Which fuses are on? How big is it?
# =============================================================
param([string]$Dir = 'dist')
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$unpacked = Join-Path $Dir 'win-unpacked'
$exe = Get-ChildItem $unpacked -Filter *.exe -ErrorAction SilentlyContinue | Where-Object Name -notlike 'Uninstall*' | Select-Object -First 1
if (-not $exe) { Write-Host "No $unpacked\*.exe yet. Run: npm run pack (or npm run dist)"; exit 1 }

function Show-Title($text) { Write-Host ''; Write-Host "== $text ==" -ForegroundColor Cyan }

Show-Title "Artifacts in $Dir"
Get-ChildItem $Dir -File | Format-Table Name, @{n = 'MB'; e = { [math]::Round($_.Length / 1MB, 1) } } -AutoSize | Out-String | Write-Host

Show-Title "Metadata of $($exe.Name) (Explorer: right-click > Properties > Details)"
$exe.VersionInfo | Format-List ProductName, FileDescription, ProductVersion, FileVersion, CompanyName, LegalCopyright, LegalTrademarks | Out-String | Write-Host

Show-Title 'Size of the unpacked app'
$total = (Get-ChildItem $unpacked -Recurse -File | Measure-Object Length -Sum).Sum
$asar = Get-Item (Join-Path $unpacked 'resources\app.asar') -ErrorAction SilentlyContinue
Write-Host ("  whole folder:  {0,8:N1} MB  (mostly Electron/Chromium itself)" -f ($total / 1MB))
if ($asar) { Write-Host ("  app.asar:      {0,8:N1} MB  (YOUR code + node_modules)" -f ($asar.Length / 1MB)) }
else { Write-Host '  app.asar:      not found (built with asar: false?)' }
$unp = Join-Path $unpacked 'resources\app.asar.unpacked'
if (Test-Path $unp) {
  $u = (Get-ChildItem $unp -Recurse -File | Measure-Object Length -Sum).Sum
  Write-Host ("  .unpacked:     {0,8:N1} MB" -f ($u / 1MB))
}
$upd = Join-Path $unpacked 'resources\app-update.yml'
if (Test-Path $upd) { Write-Host "  app-update.yml: present (auto-update configured)" }
else { Write-Host "  app-update.yml: missing (written for NSIS builds only; --dir, portable, zip and msi do not auto-update)" }

Show-Title 'Code signatures'
Get-ChildItem (Join-Path $Dir '*.exe'), (Join-Path $Dir '*.msi'), $exe.FullName -ErrorAction SilentlyContinue |
  Get-AuthenticodeSignature |
  Format-Table @{n = 'File'; e = { Split-Path $_.Path -Leaf } }, Status, @{n = 'Signer'; e = { $_.SignerCertificate.Subject } } -AutoSize |
  Out-String | Write-Host
Write-Host '  NotSigned = SmartScreen will warn. UnknownError = signed by an untrusted (test) cert. Valid = trusted.'

Show-Title 'Electron fuses'
node node_modules/@electron/fuses/dist/bin.js read --app $exe.FullName 2>&1 |
  Where-Object { $_ -notmatch 'undefined' } | ForEach-Object { Write-Host "  $_" }
