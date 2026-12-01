// =============================================================
// Measure startup, fast vs slow (lesson 01)
//
//   npm run measure-startup            5 runs each
//   npm run measure-startup -- 10      10 runs each
//
// Starts Electron directly (no Playwright: it adds an inspector and its
// own overhead), with PERF_LAB_EXIT_AFTER_LOAD=1 so main prints its startup
// marks and quits. Reports the MEDIAN of each mark: single runs are noisy
// (disk cache, antivirus, other apps), so never trust one measurement.
// The first run of each mode is usually slower ("cold" disk cache).
// =============================================================
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const electronExe = createRequire(import.meta.url)('electron');
const RUNS = Number(process.argv[2] ?? 5);

function runOnce(args) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'perf-lab-startup-'));
  const wallStart = performance.now();
  return new Promise((resolve, reject) => {
    const child = spawn(electronExe, [...args, '.'], {
      cwd: ROOT,
      env: { ...process.env, PERF_LAB_EXIT_AFTER_LOAD: '1', PERF_LAB_USER_DATA: userData },
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    const timer = setTimeout(() => child.kill(), 30_000);
    child.on('exit', () => {
      clearTimeout(timer);
      fs.rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      const line = out.split('\n').find((l) => l.startsWith('PERF_LAB_MARKS '));
      if (!line) return reject(new Error(`no marks printed:\n${out}`));
      resolve({ marks: JSON.parse(line.slice('PERF_LAB_MARKS '.length)), wallMs: performance.now() - wallStart });
    });
  });
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
/** "initEverythingSync() took 76 ms" and "…took 81 ms" are the same mark. */
const key = (name) => name.replace(/\(\d+ ms\)|\d+ ms/g, 'N ms');

async function measure(label, args) {
  const runs = [];
  for (let i = 0; i < RUNS; i++) runs.push(await runOnce(args));
  const names = [...new Set(runs.flatMap((r) => r.marks.map((m) => key(m.name))))];
  const rows = names.map((name) => {
    const values = runs.map((r) => r.marks.find((m) => key(m.name) === name)?.at).filter((v) => v !== undefined);
    return { name, ms: Math.round(median(values)) };
  });
  rows.sort((a, b) => a.ms - b.ms);
  console.log(`\n${label}  (median of ${RUNS} runs, ms since the process started)`);
  for (const r of rows) console.log(`  ${String(r.ms).padStart(5)}  ${r.name}`);
  return rows;
}

console.log(`Electron ${createRequire(import.meta.url)('electron/package.json').version}, ${os.cpus()[0].model}`);
const fast = await measure('FAST  npm start', []);
const slow = await measure('SLOW  npm run start:slow', ['--slow-start']);

const at = (rows, prefix) => rows.find((r) => r.name.startsWith(prefix))?.ms;
console.log('\nWhen does the user see the finished first screen? (\'ready-to-show\')');
console.log(`  fast: ${at(fast, "'ready-to-show'")} ms   slow: ${at(slow, "'ready-to-show'")} ms`);
console.log("Slow mode shows an EMPTY window at 'BrowserWindow created'; fast mode shows nothing until the page is painted.");
