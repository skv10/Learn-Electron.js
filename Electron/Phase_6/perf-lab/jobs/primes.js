// =============================================================
// The CPU-heavy job used everywhere in Phase 6: count the primes below N.
//
// Deliberately slow (trial division), so you can FEEL where it runs:
// on the main thread it freezes the app, in a worker nobody notices.
// Stands in for real work: parsing a big file, hashing, image resizing,
// building a search index, compressing an export…
//
// Plain JavaScript, no imports: the same file runs in main (require), a
// worker thread (require), a utilityProcess (require) AND a browser Web
// Worker (importScripts). See the bottom of the file.
// =============================================================

function isPrime(n) {
  if (n < 2) return false;
  if (n % 2 === 0) return n === 2;
  for (let d = 3; d * d <= n; d += 2) if (n % d === 0) return false;
  return true;
}

/**
 * Synchronous: runs to the end without ever letting anything else run.
 * @param {number} limit count primes below this
 * @param {(done: number) => void} [onProgress] called ~20 times with 0..1
 */
function countPrimes(limit, onProgress) {
  let count = 0;
  const step = Math.max(1, Math.floor(limit / 20));
  for (let n = 0; n < limit; n++) {
    if (isPrime(n)) count++;
    if (onProgress && n % step === 0 && n > 0) onProgress(n / limit);
  }
  onProgress?.(1);
  return count;
}

/**
 * "Cooperative" version for the main thread: does a slice of work, then
 * yields with setImmediate so IPC, timers and window events get a turn.
 * Main stays responsive, but the job takes longer and still competes with
 * everything else for the same thread.
 */
async function countPrimesChunked(limit, onProgress, sliceMs = 8) {
  let count = 0;
  let n = 0;
  while (n < limit) {
    const sliceEnd = performance.now() + sliceMs;
    while (n < limit && performance.now() < sliceEnd) {
      // check the clock every 1000 numbers, not every number (it isn't free)
      const stop = Math.min(limit, n + 1000);
      for (; n < stop; n++) if (isPrime(n)) count++;
    }
    onProgress?.(n / limit);
    await new Promise((resolve) => setImmediate(resolve));
  }
  return count;
}

// GOTCHA (found the hard way): in a page, every classic <script> shares ONE
// global scope. This line used to say `const api = …`, and renderer.js
// also declares `const api`: "Identifier 'api' has already been declared",
// and renderer.js never ran. Hence the unusual name.
const primesExports = { isPrime, countPrimes, countPrimesChunked };
if (typeof module === 'object' && module.exports) module.exports = primesExports; // Node: main, worker thread, utilityProcess
else self.primes = primesExports; // page (<script>) and Web Worker (importScripts)
