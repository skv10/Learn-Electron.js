// =============================================================
// PHASE 6 CHECKPOINT · performance and memory, as tests
//
//   npm run e2e:only   (after a build)   or   npm run e2e
//
// Each test is one lesson turned into a measurement with a budget:
//   startup    → lesson 01 (the "first screen after N ms" log line)
//   lazy pages → lesson 01 (page chunks load on first visit)
//   analyze    → lesson 02 (a utility process keeps main responsive)
//   leaks      → lesson 03 (DOM nodes and listeners stay flat)
// =============================================================
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ELECTRON_EXE = createRequire(import.meta.url)('electron');

const STARTUP_BUDGET_MS = 3_000; // generous: CI machines are slow
const MAIN_PING_BUDGET_MS = 250;

describe('Angular Desk · Phase 6', () => {
  let app, page, userData, logFile;

  before(async () => {
    userData = fs.mkdtempSync(path.join(os.tmpdir(), 'desk6-e2e-'));
    logFile = path.join(userData, 'logs', 'main.log');
    app = await electron.launch({ executablePath: ELECTRON_EXE, args: ['.'], cwd: ROOT, env: { ...process.env, DESK_USER_DATA: userData } });
    page = await app.firstWindow();
    await page.locator('app-root nav').waitFor();
  });
  after(async () => {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
    await app.close().catch(() => {});
    fs.rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });

  /** Read a value from main.log, waiting for the line to appear. */
  async function fromLog(regex) {
    for (let i = 0; i < 100; i++) {
      const m = fs.existsSync(logFile) && fs.readFileSync(logFile, 'utf-8').match(regex);
      if (m) return m;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`${regex} not found in main.log`);
  }

  /** How long main takes to run an (empty) function: a ping, like the Perf Lab's. */
  async function pingMain() {
    const started = performance.now();
    await app.evaluate(() => 0); // goes through main's event loop
    return performance.now() - started;
  }


  test(`startup: the first screen appears within ${STARTUP_BUDGET_MS} ms`, async () => {
    const [, ms] = await fromLog(/first screen after (\d+) ms/);
    assert.ok(Number(ms) < STARTUP_BUDGET_MS, `first screen after ${ms} ms`);
  });

  test('lazy pages: the editor chunk is loaded on the first visit, not at startup', async () => {
    // performance.getEntriesByType('resource') would be the web way, but it
    // records nothing for file:// scripts (tried: always empty). V8 itself
    // reports every script it parses, over the DevTools protocol.
    const cdp = await page.context().newCDPSession(page);
    const chunks = new Set();
    cdp.on('Debugger.scriptParsed', ({ url }) => {
      const name = url.split('/').pop();
      if (name.startsWith('chunk-')) chunks.add(name);
    });
    await cdp.send('Debugger.enable'); // replays every script parsed so far, then reports new ones
    const atStart = [...chunks];
    await page.getByRole('link', { name: /Checkpoint: Editor/ }).click();
    await page.locator('textarea.editor').waitFor();
    const afterVisit = [...chunks];
    await cdp.detach();
    console.log(`  chunks at startup: ${atStart.length}, after opening the editor: ${afterVisit.length}`);
    assert.ok(afterVisit.length > atStart.length, `chunks at start: ${atStart}, after: ${afterVisit}`);
  });

  test('analyze: 4 MB in a utility process, while main keeps answering', async () => {
    const text = 'Electron apps should never block the main process. '.repeat(80_000); // ≈ 4.1 MB
    await page.locator('textarea.editor').fill(text);
    await page.getByTestId('analyze').click();

    // While it runs: ping main and look for the utility process.
    let worstPing = 0;
    let sawUtility = false;
    while (!(await page.getByTestId('stats').isVisible())) {
      worstPing = Math.max(worstPing, await pingMain());
      sawUtility ||= await app.evaluate(({ app }) => app.getAppMetrics().some((m) => m.type === 'Utility' && m.name === 'Angular Desk analyzer'));
      await new Promise((r) => setTimeout(r, 20));
    }
    const stats = await page.getByTestId('stats').textContent();
    assert.match(stats, /^\s*640000 words · 8 unique · 80000 sentences/);
    assert.ok(sawUtility, 'the analyzer never showed up in app.getAppMetrics()');
    assert.ok(worstPing < MAIN_PING_BUDGET_MS, `main took ${Math.round(worstPing)} ms to answer during the analysis`);
    const [, tookMs] = await fromLog(/analyzed \d+ chars in (\d+) ms \(utility process\)/);
    console.log(`  analysis: ${tookMs} ms in the utility process, worst main ping ${Math.round(worstPing)} ms`);
  });

  test('leaks: 60 page changes later, DOM nodes and listeners are back where they were', async () => {
    // Back to a small document first, or the 4 MB text dominates everything.
    await page.locator('textarea.editor').fill('');
    const cdp = await page.context().newCDPSession(page); // Chrome DevTools Protocol, like DevTools itself
    const links = ['Where am I?', 'Files', 'Zone.js', 'Routing', 'file://', 'Checkpoint: Editor'];
    const tour = async (rounds) => {
      for (let i = 0; i < rounds; i++) for (const name of links) await page.getByRole('link', { name: new RegExp(name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')) }).click();
    };
    const measure = async () => {
      await page.getByRole('link', { name: /Where am I\?/ }).click(); // always measure on the same page
      await page.waitForTimeout(200);
      await cdp.send('HeapProfiler.collectGarbage');
      const dom = await cdp.send('Memory.getDOMCounters'); // { documents, nodes, jsEventListeners }
      const { usedSize } = await cdp.send('Runtime.getHeapUsage');
      // GOTCHA: Zone.js patches addEventListener. It adds ONE native listener
      // per event type and keeps the real ones in its own list, so
      // getEventListeners() and getDOMCounters().jsEventListeners don't see
      // leaked listeners (tried: a listener added on every visit stayed "1").
      // Zone's list is on the target, under __zone_symbol__<event><capture>.
      // window and document outlive every component, so leaks pile up there.
      const zoneListeners = await page.evaluate(() => {
        let total = 0;
        for (const target of [window, document])
          for (const key of Object.getOwnPropertyNames(target))
            if (/^__zone_symbol__.+(true|false)$/.test(key) && Array.isArray(target[key])) total += target[key].length;
        return total;
      });
      return { ...dom, zoneListeners, heapMB: +(usedSize / 1024 / 1024).toFixed(2) };
    };

    await tour(2); // warm up: every page loaded once (lazy chunks, caches)
    const before = await measure();
    await tour(10); // 60 navigations
    const later = await measure();
    console.log(`  before: ${JSON.stringify(before)}\n  after:  ${JSON.stringify(later)}`);

    // A leak grows with every visit (60× here). Small noise is fine.
    assert.ok(later.nodes <= before.nodes * 1.1 + 50, `DOM nodes ${before.nodes} → ${later.nodes}`);
    assert.ok(later.jsEventListeners <= before.jsEventListeners + 20, `listeners ${before.jsEventListeners} → ${later.jsEventListeners}`);
    assert.ok(later.zoneListeners <= before.zoneListeners + 2, `window/document listeners ${before.zoneListeners} → ${later.zoneListeners}`);
    assert.ok(later.heapMB < before.heapMB + 5, `JS heap ${before.heapMB.toFixed(1)} → ${later.heapMB.toFixed(1)} MB`);
    await cdp.detach();
  });
});
