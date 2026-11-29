// =============================================================
// Build a SIGNED installer with the test certificate (lesson 06)
// Run: npm run sign:cert   (once)
//      npm run dist:signed
//
// electron-builder signs on Windows when it finds a certificate in:
//   CSC_LINK          path (or base64) of a .pfx file
//   CSC_KEY_PASSWORD  its password
// (WIN_CSC_LINK / WIN_CSC_KEY_PASSWORD work too, for Windows-only values.)
// Environment variables, not electron-builder.yml, because certificates and
// passwords must NEVER be committed. In CI they come from secret storage.
//
// It signs every .exe it produces: PackagingLab.exe, the uninstaller and the
// installer itself, each with a timestamp (see lesson 06 for why that matters).
// =============================================================
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const pfx = path.join(root, 'certs', 'test-cert.pfx');
if (!fs.existsSync(pfx)) {
  console.error('No certs/test-cert.pfx yet. Run: npm run sign:cert');
  process.exit(1);
}

const output = 'dist/signed';
const cli = path.join(root, 'node_modules', 'electron-builder', 'cli.js');
const result = spawnSync(
  process.execPath, // node.exe: run the CLI directly, no shell needed
  [cli, '--win', 'nsis', `-c.directories.output=${output}`],
  {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, CSC_LINK: pfx, CSC_KEY_PASSWORD: 'phase4-test' },
  },
);
if (result.status !== 0) process.exit(result.status ?? 1);

console.log('\nChecking signatures (Get-AuthenticodeSignature):\n');
spawnSync(
  'powershell',
  [
    '-NoProfile',
    '-Command',
    `Get-ChildItem '${output}\\*.exe','${output}\\win-unpacked\\*.exe' | ` +
      'Get-AuthenticodeSignature | Format-Table @{n="File";e={Split-Path $_.Path -Leaf}}, Status, ' +
      '@{n="Signer";e={$_.SignerCertificate.Subject}}, @{n="Timestamped";e={[bool]$_.TimeStamperCertificate}} -AutoSize',
  ],
  { cwd: root, stdio: 'inherit' },
);
console.log('Status "UnknownError" = signed correctly, but by a certificate Windows does not trust.');
console.log('With a real certificate it says "Valid".');
