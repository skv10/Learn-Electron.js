// =============================================================
// Upgrade rehearsal: run the Perf Lab's tests on ANOTHER Electron version
// (lesson 05)
//
//   npm run try-electron -- 44.4.3
//
// What a real upgrade looks like, without touching your project:
//   1. copy the project to a temp folder (like a branch)
//   2. install the other Electron version there
//   3. run ALL the tests
//   4. read what failed, fix it, repeat. Then do it for real.
//
// npm runs with --offline, so only versions already in the npm cache AND
// the Electron download cache work. On this machine: 44.4.3 and 33.4.11
// (`npm run electron:versions` lists the cache). A newer version would be
// downloaded: that's an online step, so ask first.
// =============================================================
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) {
  console.error('usage: npm run try-electron -- <version>   e.g. 44.4.3');
  process.exit(2);
}
const PHASE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), `try-electron-${version}-`));

const SKIP = new Set(['node_modules', 'test-results', 'checkpoint-angular', 'lessons', 'ci']);
fs.cpSync(PHASE, work, { recursive: true, filter: (src) => src === PHASE || !SKIP.has(path.basename(src)) });

const run = (cmd) => {
  console.log(`\n$ ${cmd}`);
  return spawnSync(cmd, { cwd: work, shell: true, stdio: 'inherit', env: { ...process.env, npm_config_offline: 'true', npm_config_audit: 'false', npm_config_fund: 'false' } }).status;
};

let status = run(`npm install --save-dev electron@${version}`);
// GOTCHA (found running this script with 33.4.11): older Electron packages
// fetch their binary in a POSTINSTALL script, and npm 11 doesn't run install
// scripts unless the project allows them ("allowScripts"), so you get
// "Electron failed to install correctly". Electron 45 fetches lazily on the
// first run instead. Running install.js by hand takes the zip from the
// Electron cache (no download when that version is cached).
const electronDir = path.join(work, 'node_modules', 'electron');
if (status === 0 && !fs.existsSync(path.join(electronDir, 'path.txt'))) {
  status = run('node node_modules/electron/install.js');
}
// GOTCHA 2: with Node 26, Electron 33's install.js finds the zip in the cache,
// then exits with code 0 WITHOUT unzipping it (its old extract-zip/yauzl
// stop silently). So old Electron versions can't install themselves on a
// new Node. Do what install.js does: unzip the cached zip into dist/ and
// write path.txt. (Windows only: tar.exe ships with Windows 10 and later.)
if (status === 0 && !fs.existsSync(path.join(electronDir, 'path.txt')) && process.platform === 'win32') {
  const cache = path.join(process.env.LOCALAPPDATA ?? '', 'electron', 'Cache');
  const zipName = `electron-v${version}-win32-x64.zip`;
  const zip = fs.existsSync(cache)
    ? fs.readdirSync(cache, { recursive: true }).map(String).find((f) => path.basename(f) === zipName)
    : undefined;
  if (!zip) {
    console.error(`\n✖ ${zipName} is not in ${cache}: it would have to be downloaded (ask first).`);
    status = 1;
  } else {
    console.log(`\ninstall.js didn't unzip it: unzipping ${zipName} from the cache by hand`);
    fs.mkdirSync(path.join(electronDir, 'dist'), { recursive: true });
    // Windows' own tar.exe by full path: a GNU tar from Git Bash may come first
    // on PATH and read "C:" as a remote host name.
    const tar = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
    status = run(`"${tar}" -xf "${path.join(cache, zip)}" -C "${path.join(electronDir, 'dist')}"`);
    if (status === 0) fs.writeFileSync(path.join(electronDir, 'path.txt'), 'electron.exe');
  }
}
if (status === 0) {
  run('node -e "console.log(\'electron now:\', require(\'electron/package.json\').version)"');
  status = run('npm run test:all');
}
fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
console.log(status === 0 ? `\n✔ Electron ${version}: all tests pass` : `\n✖ Electron ${version}: see the failures above`);
process.exit(status ?? 1);
