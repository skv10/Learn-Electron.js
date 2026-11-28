// =============================================================
// 01 - Callbacks -> Promises -> async/await
// Why it matters for Electron: every IPC call from Angular to the main
// process (`ipcRenderer.invoke`) returns a Promise. You must be fluent
// with async code and error handling.
// Run: npm run async
// =============================================================

// Fake "slow" operation, e.g. reading a big file in the main process
function readUserCallback(id, callback) {
  setTimeout(() => {
    if (id <= 0) return callback(new Error('Invalid id'));
    callback(null, { id, name: `User${id}` });
  }, 200);
}

// 1. Callback style (old Node style: error-first callbacks)
function demoCallbacks() {
  return new Promise((done) => {
    readUserCallback(1, (err, user) => {
      if (err) return console.error(err.message);
      console.log('1) callback  :', user);
      done();
    });
  });
}

// 2. Wrap a callback API in a Promise (you'll do this often)
function readUser(id) {
  return new Promise((resolve, reject) => {
    readUserCallback(id, (err, user) => (err ? reject(err) : resolve(user)));
  });
}

async function main() {
  await demoCallbacks();

  // 3. Promise .then/.catch
  await readUser(2)
    .then((u) => console.log('2) .then     :', u))
    .catch((e) => console.error(e.message));

  // 4. async/await with try/catch (preferred style)
  try {
    const user = await readUser(3);
    console.log('3) await     :', user);
    await readUser(-1); // will throw
  } catch (err) {
    console.log('4) caught    :', err.message);
  }

  // 5. Run in parallel - Promise.all (fails fast if any fails)
  console.time('5) Promise.all (parallel)');
  const users = await Promise.all([readUser(4), readUser(5), readUser(6)]);
  console.timeEnd('5) Promise.all (parallel)'); // ~200ms, not 600ms
  console.log('   results   :', users.map((u) => u.name));

  // 6. Promise.allSettled - get every result, even failures
  const settled = await Promise.allSettled([readUser(7), readUser(0)]);
  console.log('6) allSettled:', settled.map((r) => r.status));

  // 7. Timeout pattern - useful so an IPC call never hangs forever
  const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error(`Timed out after ${ms}ms`)), ms));
  try {
    await Promise.race([readUser(8), timeout(50)]);
  } catch (err) {
    console.log('7) race      :', err.message);
  }
}

main();

// 🧪 TRY IT: write `retry(fn, times)` that retries a failing async function
// up to `times` times before giving up.
