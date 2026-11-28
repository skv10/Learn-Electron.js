// =============================================================
// 02 - The `fs` module (file system)
// Why it matters for Electron: the main process is where your app
// reads/writes files (settings, exports, logs). The Angular side
// will ask the main process to do this via IPC (Phase 1).
// Run: npm run fs
// =============================================================
const fs = require('fs');            // callback + sync APIs
const fsp = require('fs/promises');  // promise API (preferred)
const path = require('path');

const sandbox = path.join(__dirname, 'sandbox');

async function main() {
  // 1. Create a folder (recursive: no error if it already exists)
  await fsp.mkdir(sandbox, { recursive: true });
  console.log('Created folder:', sandbox);

  // 2. Write a text file
  const notePath = path.join(sandbox, 'note.txt');
  await fsp.writeFile(notePath, 'Hello from Node.js!\n', 'utf-8');
  console.log('Wrote:', notePath);

  // 3. Append to it
  await fsp.appendFile(notePath, 'This line was appended.\n');

  // 4. Read it back
  const text = await fsp.readFile(notePath, 'utf-8');
  console.log('Read back:\n' + text);

  // 5. JSON files - this is exactly how simple app settings are stored
  const settingsPath = path.join(sandbox, 'settings.json');
  const settings = { theme: 'dark', windowWidth: 1280, windowHeight: 800 };
  await fsp.writeFile(settingsPath, JSON.stringify(settings, null, 2));
  const loaded = JSON.parse(await fsp.readFile(settingsPath, 'utf-8'));
  console.log('Loaded settings:', loaded);

  // 6. File info
  const stats = await fsp.stat(notePath);
  console.log(`note.txt is ${stats.size} bytes, isFile=${stats.isFile()}, modified=${stats.mtime.toISOString()}`);

  // 7. List a directory
  const entries = await fsp.readdir(sandbox, { withFileTypes: true });
  console.log('Sandbox contains:', entries.map(e => `${e.name}${e.isDirectory() ? '/' : ''}`));

  // 8. Sync API exists too - fine for startup scripts, but AVOID in the
  //    Electron main process during runtime: it blocks the whole app UI.
  console.log('existsSync(note.txt):', fs.existsSync(notePath));

  // 9. Error handling - reading a missing file
  try {
    await fsp.readFile(path.join(sandbox, 'missing.txt'), 'utf-8');
  } catch (err) {
    console.log('Expected error code:', err.code); // ENOENT = file not found
  }

  // 10. Clean up
  await fsp.rm(sandbox, { recursive: true, force: true });
  console.log('Removed sandbox folder');
}

main();

// 🧪 TRY IT: write a function `loadSettings(defaults)` that returns the
// saved settings merged with defaults, or the defaults if the file is missing.
