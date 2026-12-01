// =============================================================
// E2E helpers: start the Bug Lab under Playwright, with a clean userData.
//
// playwright-core's `_electron` starts the REAL Electron binary with your
// app, and gives you two handles:
//   electronApp  → the MAIN process: electronApp.evaluate(({ app, dialog }) => …)
//   page         → a WINDOW (renderer): click, fill, read text, screenshot
// =============================================================
import { _electron as electron } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
/** require('electron') from Node (not from Electron) = the path to electron.exe */
const ELECTRON_EXE = require('electron');

/**
 * Launch the app. Every launch gets its own empty userData folder, so tests
 * never see logs, window positions or crash dumps from earlier runs.
 */
export async function launchBugLab() {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'bug-lab-e2e-'));
  const electronApp = await electron.launch({
    executablePath: ELECTRON_EXE,
    args: [ROOT], // same as `electron .` in the Phase_5 folder
    cwd: ROOT,
    env: { ...process.env, BUG_LAB_USER_DATA: userData },
    timeout: 30_000,
  });
  const page = await electronApp.firstWindow();
  await page.waitForLoadState('domcontentloaded');

  // Collect the page's console errors: often the first clue when a test fails.
  const consoleErrors = [];
  page.on('console', (msg) => msg.type() === 'error' && consoleErrors.push(msg.text()));

  // Optional trace (lesson 04): E2E_TRACE=1 npm run test:e2e
  if (process.env.E2E_TRACE) await electronApp.context().tracing.start({ screenshots: true, snapshots: true });

  return { electronApp, page, userData, consoleErrors, logFile: path.join(userData, 'logs', 'main.log') };
}

/** Close the app (and save the trace, if one was started). */
export async function closeBugLab(lab, name = 'bug-lab') {
  if (!lab) return;
  if (process.env.E2E_TRACE) {
    await lab.electronApp
      .context()
      .tracing.stop({ path: path.join(ROOT, 'test-results', `${name}-trace.zip`) })
      .catch(() => {});
  }
  await lab.electronApp.close().catch(() => {}); // already gone after a main crash
  // Delete the temporary userData (logs, dumps…). E2E_KEEP_DATA=1 keeps it to look at.
  if (process.env.E2E_KEEP_DATA) console.log(`userData kept: ${lab.userData}`);
  else fs.rmSync(lab.userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

/** Screenshot into test-results/, named after the test. */
export async function screenshot(page, testName) {
  const file = path.join(ROOT, 'test-results', `${testName.replace(/[^\w-]+/g, '_').slice(0, 80)}.png`);
  await page.screenshot({ path: file }).catch(() => {}); // the page may be gone (crash tests)
  return file;
}

/** Poll until `predicate()` is truthy (or throw after `timeout` ms). */
export async function waitUntil(predicate, { timeout = 10_000, interval = 100, message = 'condition' } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    const value = await predicate();
    if (value) return value;
    if (Date.now() > end) throw new Error(`Timed out after ${timeout} ms waiting for ${message}`);
    await new Promise((r) => setTimeout(r, interval));
  }
}

/** Wait until the log file contains `text`. Returns the whole log. */
export function waitForLog(logFile, text, timeout = 10_000) {
  return waitUntil(
    () => {
      const content = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf-8') : '';
      return content.includes(text) ? content : null;
    },
    { timeout, message: `"${text}" in ${logFile}` },
  );
}

/** All .dmp files under a folder. */
export function findDumps(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.dmp'))
    .map((e) => path.join(e.parentPath, e.name));
}
