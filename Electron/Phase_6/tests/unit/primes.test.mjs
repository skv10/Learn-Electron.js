// =============================================================
// Unit tests for perf-lab/jobs/primes.js
// The job must give the SAME answer wherever it runs; these tests pin
// down that answer, so the E2E tests only have to check where it ran.
// =============================================================
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
// A default import, not { countPrimes }: primes.js sets module.exports inside an
// `if` (it also runs in browsers), and Node can only find NAMED exports of a
// CommonJS file when they're assigned plainly. "Named export not found" otherwise.
import primes from '../../perf-lab/jobs/primes.js';

const { countPrimes, countPrimesChunked, isPrime } = primes;

describe('isPrime()', () => {
  test('small numbers', () => {
    assert.deepEqual(
      [0, 1, 2, 3, 4, 5, 9, 25, 29, 97].map(isPrime),
      [false, false, true, true, false, true, false, false, true, true],
    );
  });
});

describe('countPrimes()', () => {
  // Known values of π(n), the number of primes below n.
  for (const [limit, expected] of [[10, 4], [100, 25], [100_000, 9_592], [1_000_000, 78_498]]) {
    test(`${limit.toLocaleString('en')} → ${expected.toLocaleString('en')}`, () => {
      assert.equal(countPrimes(limit), expected);
    });
  }

  test('reports progress from 0 to 1, never backwards', () => {
    const seen = [];
    countPrimes(100_000, (done) => seen.push(done));
    assert.ok(seen.length >= 20);
    assert.equal(seen.at(-1), 1);
    assert.deepEqual(seen, [...seen].sort((a, b) => a - b));
  });
});

describe('countPrimesChunked()', () => {
  test('gives the same answer as the sync version', async () => {
    assert.equal(await countPrimesChunked(1_000_000), 78_498);
  });

  test('lets other work run WHILE it counts (that is the whole point)', async () => {
    let otherWorkRan = false;
    setImmediate(() => (otherWorkRan = true)); // queued before the job starts
    const job = countPrimesChunked(2_000_000);
    // With the sync version, nothing else could run until the end.
    let ranBeforeTheEnd = false;
    setTimeout(() => (ranBeforeTheEnd = true), 0);
    await job;
    assert.equal(otherWorkRan, true);
    assert.equal(ranBeforeTheEnd, true);
  });
});
