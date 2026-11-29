# =============================================================
# Creates a SELF-SIGNED code-signing certificate for lesson 06.
# Run: npm run sign:cert
#
# What you get: certs\test-cert.pfx (certificate + private key, password
# protected). Windows does NOT trust it (nobody vouches for it), so signed
# files show "not trusted" and SmartScreen still warns. It's for learning the
# MECHANICS of signing only: real certificates come from a Certificate
# Authority or a signing service (see lessons/06-code-signing.md).
#
# The certificate is created in your personal store, exported to the .pfx,
# then REMOVED from the store, so nothing stays installed on your machine.
# =============================================================
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$certDir = Join-Path $root 'certs'
$pfx = Join-Path $certDir 'test-cert.pfx'
$password = 'phase4-test'   # a test password for a throwaway certificate. NEVER do this with a real one

New-Item -ItemType Directory -Force $certDir | Out-Null

$cert = New-SelfSignedCertificate `
  -Type CodeSigningCert `
  -Subject 'CN=Electron Learner (TEST ONLY)' `
  -KeyAlgorithm RSA -KeyLength 3072 `
  -HashAlgorithm SHA256 `
  -NotAfter (Get-Date).AddYears(1) `
  -CertStoreLocation Cert:\CurrentUser\My

$secure = ConvertTo-SecureString -String $password -Force -AsPlainText
Export-PfxCertificate -Cert $cert -FilePath $pfx -Password $secure | Out-Null
Remove-Item "Cert:\CurrentUser\My\$($cert.Thumbprint)"

Write-Host "Created $pfx"
Write-Host "  Subject:    $($cert.Subject)"
Write-Host "  Thumbprint: $($cert.Thumbprint)"
Write-Host "  Expires:    $($cert.NotAfter)"
Write-Host "  Password:   $password"
Write-Host ""
Write-Host "Next: npm run dist:signed"
