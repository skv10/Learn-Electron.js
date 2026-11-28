// =============================================================
// 04 - `child_process` (running other programs)
// Why it matters for Electron: desktop apps sometimes launch external
// tools (a CLI, a script, a printer utility). Dev tooling like
// "run ng serve and electron together" is also built on this.
// Run: npm run child
// =============================================================
const { exec, execFile, spawn } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

async function main() {
  // 1. execFile - runs a program directly with an args array (safer: no shell)
  const { stdout } = await execFileAsync(process.execPath, ['-v']); // process.execPath = node.exe
  console.log('1) node version via execFile:', stdout.trim());

  // 2. exec - runs a command through a shell. Convenient, but NEVER pass
  //    user input into it (command injection risk).
  await new Promise((resolve) => {
    exec('npm -v', (err, out) => {
      console.log('2) npm version via exec    :', err ? err.message : out.trim());
      resolve();
    });
  });

  // 3. spawn - streams output as it arrives. Best for long-running processes
  //    (e.g. `ng serve`), where you want live logs.
  await new Promise((resolve) => {
    const child = spawn(process.execPath, [
      '-e',
      'let i=1; const t=setInterval(()=>{console.log("tick "+i); if(++i>3){clearInterval(t)}},300)',
    ]);
    child.stdout.on('data', (data) => process.stdout.write('3) [child] ' + data));
    child.on('close', (code) => {
      console.log(`3) child exited with code ${code}`);
      resolve();
    });
  });
}

main();

// 🧪 TRY IT: use spawn to run `git --version` (or any tool you have) and
// handle the 'error' event for when the program isn't installed.
