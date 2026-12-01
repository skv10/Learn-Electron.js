// =============================================================
// E2E helpers for the Perf Lab (same pattern as Phase 5).
// =============================================================
import { _electron as electron } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ELECTRON_EXE = createRequire(import.meta.url)('electron');

/** Start the Perf Lab with a clean userData. extraArgs: e.g. ['--js-flags=--expose-gc'] */
export async function launchPerfLab(extraArgs = []) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'perf-lab-e2e-'));
  const app = await electron.launch({
    executablePath: ELECTRON_EXE,
    args: [...extraArgs, ROOT],
    cwd: ROOT,
    env: { ...process.env, PERF_LAB_USER_DATA: userData },
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('load');
  return { app, page, userData };
}

export async function closePerfLab(lab) {
  if (!lab) return;
  await lab.app.close().catch(() => {});
  fs.rmSync(lab.userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

/** Click a job button and wait for its result row (window.lastJob). */
export async function runJob(page, mode, limit) {
  await page.evaluate(() => (window.lastJob = null));
  if (limit) await page.fill('#limit', String(limit));
  await page.click(`[data-mode="${mode}"]`);
  await page.waitForFunction((m) => window.lastJob?.mode === m, mode, { timeout: 60_000 });
  return page.evaluate(() => window.lastJob);
}
