// =============================================================
// Runs the job in a browser WEB WORKER, started by the PAGE (lesson 02):
//   new Worker('jobs/web-worker.js')
// A thread inside the renderer process. No Node.js, no Electron: only web
// APIs, like a worker on a website. Keeps the page smooth; main never
// even knows the job exists.
// =============================================================
importScripts('primes.js');

self.onmessage = ({ data }) => {
  const started = performance.now();
  const count = self.primes.countPrimes(data.limit, (done) => self.postMessage({ type: 'progress', done }));
  self.postMessage({ type: 'result', count, ms: performance.now() - started });
};
