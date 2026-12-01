// =============================================================
// Runs the job in a Node.js WORKER THREAD (lesson 02).
// Started from main.js with: new Worker(__dirname + '/jobs/worker-thread.js', { workerData })
//
// Same process as main, separate thread with its own V8 heap and event
// loop. Talks to main with postMessage. Full Node.js API in here.
// =============================================================
const { parentPort, workerData } = require('node:worker_threads');
const { countPrimes } = require('./primes');

const started = performance.now();
const count = countPrimes(workerData.limit, (done) => parentPort.postMessage({ type: 'progress', done }));
parentPort.postMessage({ type: 'result', count, ms: performance.now() - started });
