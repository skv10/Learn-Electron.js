// =============================================================
// E2E tests for the Perf Lab: performance and leaks as TESTS
//
//   npm run test:e2e
//
// "It feels slow" can't fail a build. A number with a limit can. Each
// test here turns one lesson into a measurement plus a budget, so a change
// that blocks main or leaks windows fails before it ships.
//
// Budgets are generous on purpose: CI machines are slower and noisier
// than your laptop. The goal is to catch "10× worse", not "5% worse".
// =============================================================
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { closePerfLab, launchPerfLab, runJob } from './helpers.mjs';

describe('Perf Lab', () => {
  let lab;
  // --expose-gc so the memory test can force a garbage collection.
  before(async () => {
    lab = await launchPerfLab(['--js-flags=--expose-gc']);
  });
  after(() => closePerfLab(lab));

  // ---------- Lesson 01: startup ----------
  test('startup: the page has loaded within the budget (3 s)', async () => {
    const marks = await lab.page.evaluate(() => window.perfLab.getMarks());
    const loaded = marks.find((m) => m.name === "'did-finish-load'");
    assert.ok(loaded, 'no did-finish-load mark');
    assert.ok(loaded.at < 3_000, `did-finish-load at ${loaded.at} ms`);
    // Deferred work must come AFTER the page, never before it.
    const deferred = marks.find((m) => m.name.startsWith('deferred'));
    assert.ok(deferred.at >= loaded.at);
  });

  test('startup: the heavy module is NOT loaded until it is used (lazy require)', async () => {
    await lab.page.click('#useHeavy');
    await lab.page.locator('#heavyResult', { hasText: 'loaded now, on first use' }).waitFor();
  });

  // ---------- Lesson 02: the job gives the same answer everywhere ----------
  for (const mode of ['main-sync', 'main-chunked', 'worker-thread', 'utility-process', 'web-worker', 'renderer-sync']) {
    test(`job in ${mode}: π(3,000,000) = 216,816`, async () => {
      const result = await runJob(lab.page, mode, 3_000_000);
      assert.equal(result.count, 216_816);
    });
  }

  // ---------- Lesson 02: …but only some places keep the app responsive ----------
  const LIMIT = 6_000_000; // ≈ 1–1.5 s of work on a laptop
  test('main-sync BLOCKS main: a ping waits for the whole job', async () => {
    const r = await runJob(lab.page, 'main-sync', LIMIT);
    assert.ok(r.worstPing > 300, `worst ping only ${r.worstPing} ms (job ${r.ms} ms)`);
  });

  for (const mode of ['worker-thread', 'utility-process', 'main-chunked']) {
    test(`${mode} keeps main responsive (worst ping < 150 ms)`, async () => {
      const r = await runJob(lab.page, mode, LIMIT);
      assert.ok(r.worstPing < 150, `worst ping ${r.worstPing} ms during a ${r.ms} ms job`);
    });
  }

  test('renderer-sync freezes the PAGE (not main); the Web Worker does not', async () => {
    const sync = await runJob(lab.page, 'renderer-sync', LIMIT);
    assert.ok(sync.worstFrame > 300, `worst frame only ${sync.worstFrame} ms`);
    const worker = await runJob(lab.page, 'web-worker', LIMIT);
    assert.ok(worker.worstFrame < 150, `worst frame ${worker.worstFrame} ms with a Web Worker`);
  });

  test('the utility process shows up in app.getAppMetrics() while it works', async () => {
    await lab.page.fill('#limit', String(LIMIT));
    await lab.page.click('[data-mode="utility-process"]');
    let seen = false;
    for (let i = 0; i < 50 && !seen; i++) {
      seen = await lab.app.evaluate(({ app }) =>
        // fork()'s `serviceName` option shows up as `name` here; `serviceName`
        // is Electron's internal 'node.mojom.NodeService' for every utility process.
        app.getAppMetrics().some((m) => m.type === 'Utility' && m.name === 'Perf Lab prime counter'),
      );
      if (!seen) await new Promise((r) => setTimeout(r, 50));
    }
    await lab.page.waitForFunction(() => window.lastJob?.mode === 'utility-process', null, { timeout: 30_000 });
    assert.ok(seen, 'no "Perf Lab prime counter" utility process in getAppMetrics()');
  });

  // ---------- Lesson 03: windows & listeners ----------
  const stats = () => lab.page.evaluate(() => window.perfLab.windowStats());
  const cycle = (kind) => lab.page.evaluate((k) => window.perfLab.cycleWindows(k, 10), kind);

  test('clean windows: after 10 open/close, nothing is left behind', async () => {
    const s = await cycle('clean');
    assert.equal(s.openWindows, 1); // just the Perf Lab
    assert.equal(s.cleanTimers, 0);
    assert.equal(s.helloListeners, 0); // the clean windows use ONE shared listener on another channel
    await new Promise((r) => setTimeout(r, 1_500)); // timers would fire in this time
    assert.equal((await stats()).destroyedErrors, 0);
  });

  test('leaky windows: references, listeners and timers pile up, and errors start', async () => {
    const s = await cycle('leaky');
    assert.equal(s.openWindows, 1); // the windows ARE closed…
    assert.equal(s.leakedReferences, 10); // …but main still holds all 10
    assert.equal(s.leakedDestroyed, 10);
    assert.equal(s.helloListeners, 10);
    assert.equal(s.leakyTimers, 10);
    await new Promise((r) => setTimeout(r, 1_500));
    const later = await stats();
    assert.ok(later.destroyedErrors >= 10, `only ${later.destroyedErrors} errors`);
    assert.equal(later.lastError, 'Object has been destroyed');
  });

  test('leaky windows again: Node warns about a possible listener leak', async () => {
    await cycle('leaky'); // 20 listeners now; Node warns above 10 per event
    const s = await stats();
    assert.equal(s.helloListeners, 20);
    assert.match(s.warnings.join('\n'), /MaxListenersExceededWarning.*child:hello/);
  });
});
