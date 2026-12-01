// =============================================================
// A CI run on YOUR machine (lesson 04)
//
//   npm run ci:local                 full run, ≈ 3–6 min
//   npm run ci:local -- --keep       keep the temporary "checkout" afterwards
//   npm run ci:local -- --skip-dist  everything except the installer
//
// CI is not magic. It's a script that runs on a CLEAN machine, step by
// step, and stops at the first failure. This one does what
// ci/github-actions/build.yml does on the windows-latest runner:
//
//   checkout  → copy the app's SOURCE files to an empty temp folder
//               (no node_modules, no dist: like a fresh git clone)
//   npm ci    → install exactly the lockfile (--offline here: from the
//               npm cache only, so nothing is downloaded)
//   test, test:main, e2e, dist:ci → the same npm scripts the workflow runs
//
// "Works on my machine" usually means "works with MY node_modules, MY
// build output, MY userData". The clean copy finds those problems.
// =============================================================
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PHASE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(PHASE, 'checkpoint-angular');
const keep = process.argv.includes('--keep');
const skipDist = process.argv.includes('--skip-dist');

// What a fresh `git clone` would NOT have: build output, installs, caches.
const NOT_IN_A_CHECKOUT = new Set(['node_modules', 'dist', 'dist-electron', 'release', '.angular', 'test-results']);

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-local-'));
const checkout = path.join(work, 'checkpoint-angular');
const results = [];

function step(name, fn) {
  return async () => {
    const started = performance.now();
    process.stdout.write(`\n━━━ ${name} ━━━\n`);
    try {
      await fn();
      results.push({ name, ok: true, s: (performance.now() - started) / 1000 });
    } catch (err) {
      results.push({ name, ok: false, s: (performance.now() - started) / 1000 });
      throw err;
    }
  };
}

/** Run a command in the checkout, output streamed; reject on a non-zero exit. */
function run(command, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, {
      cwd: checkout,
      shell: true, // npm is npm.cmd on Windows
      stdio: 'inherit',
      env: {
        ...process.env,
        // CI-like environment:
        CI: 'true', // many tools change behaviour in CI (no watch mode, no prompts, no colours)
        npm_config_offline: 'true', // this machine's rule: never download (lesson 04)
        npm_config_audit: 'false',
        npm_config_fund: 'false',
        ...env,
      },
    });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`"${command}" exited with code ${code}`))));
  });
}

const steps = [
  step('checkout (copy the sources to a clean folder)', () => {
    fs.cpSync(APP, checkout, {
      recursive: true,
      filter: (src) => !NOT_IN_A_CHECKOUT.has(path.basename(src)),
    });
    console.log(`→ ${checkout}`);
  }),
  step('npm ci --offline', () => run('npm ci')),
  step('npm test (Angular unit tests)', () => run('npm test')),
  step('npm run test:main (main-process unit tests)', () => run('npm run test:main')),
  step('npm run e2e (build + Playwright)', () => run('npm run e2e')),
  ...(skipDist
    ? []
    : [
        step('npm run dist:ci (installer, --publish never)', () => run('npm run dist:ci', { CSC_IDENTITY_AUTO_DISCOVERY: 'false' })),
        step('check the artifacts', () => {
          const release = path.join(checkout, 'release');
          const files = fs.readdirSync(release).filter((f) => /\.(exe|yml|blockmap)$/.test(f));
          for (const f of files) console.log(`  ${f.padEnd(42)} ${(fs.statSync(path.join(release, f)).size / 1024 / 1024).toFixed(1)} MB`);
          if (!files.some((f) => f.endsWith('.exe'))) throw new Error('no .exe in release/');
          if (!files.includes('latest.yml')) throw new Error('no latest.yml (auto-update metadata) in release/');
        }),
      ]),
];

let failed = false;
try {
  for (const s of steps) await s();
} catch (err) {
  failed = true;
  console.error(`\n✖ ${err.message}`);
}

console.log('\n━━━ summary ━━━');
for (const r of results) console.log(`${r.ok ? '✔' : '✖'} ${r.name.padEnd(48)} ${r.s.toFixed(1).padStart(6)} s`);
const skipped = steps.length - results.length;
if (skipped > 0) console.log(`  (${skipped} step(s) not run: CI stops at the first failure)`);

if (keep) console.log(`\nThe checkout is still at ${checkout}`);
else fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
process.exit(failed ? 1 : 0);
