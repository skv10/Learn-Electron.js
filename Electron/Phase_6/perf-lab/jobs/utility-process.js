// =============================================================
// Runs the job in an Electron UTILITY PROCESS (lesson 02).
// Started from main.js with: utilityProcess.fork(path.join(__dirname, 'jobs/utility-process.js'))
//
// A separate OS PROCESS (you'll see it in Task Manager and in
// app.getAppMetrics() as type "Utility"). If it crashes or runs out of
// memory, main survives. Talks to main via process.parentPort.
// =============================================================
const { countPrimes } = require('./primes');

process.parentPort.on('message', ({ data }) => {
  if (data.type !== 'start') return;
  const started = performance.now();
  const count = countPrimes(data.limit, (done) => process.parentPort.postMessage({ type: 'progress', done }));
  process.parentPort.postMessage({ type: 'result', count, ms: performance.now() - started });
});
