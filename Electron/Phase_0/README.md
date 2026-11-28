# Phase 0: Prerequisites (Practical)

Hands-on exercises for the Node.js, npm, module, async and TypeScript skills that Electron depends on.
Every file is heavily commented, so **read the code, run it, then do the 🧪 TRY IT task at the bottom of each file.**

## Setup
```powershell
cd C:\Learn_electron\Electron\Phase_0
npm install
```

## Exercises (do them in order)

| # | Folder / File | Topic | Run |
|---|---|---|---|
| 1 | `01-node-basics/01-path.js` | `path`, `__dirname`: building file paths | `npm run path` |
| 2 | `01-node-basics/02-fs.js` | `fs/promises`: read/write files, JSON settings | `npm run fs` |
| 3 | `01-node-basics/03-os-process.js` | `os`, `process.env`, `argv`, platform checks | `npm run os` |
| 4 | `01-node-basics/04-child-process.js` | `exec`, `execFile`, `spawn` | `npm run child` |
| 5 | `02-modules/commonjs/` | CommonJS: `require` / `module.exports` | `npm run cjs` |
| 6 | `02-modules/esm/` | ES Modules: `import`, `import.meta.url` | `npm run esm` |
| 7 | `03-async/01-callbacks-promises-async.js` | Callbacks, Promises, async/await, `Promise.all` | `npm run async` |
| 8 | `03-async/02-rxjs-basics.js` | RxJS: `from`, operators, wrapping events | `npm run rxjs` |
| 9 | `04-typescript/` | Separate tsconfigs for Node vs browser | `npm run ts` |
| 10 | `05-angular-build/ANGULAR_BUILD_NOTES.md` | Angular build output, `baseHref`, routing | (manual, on an Angular app) |
| ✅ | `06-checkpoint/folder-summary.js` | **Checkpoint:** folder to JSON summary | `npm run checkpoint` |

Run everything at once with `npm run all`.

## package.json lessons (look at `package.json` while reading this)
- **`scripts`:** every `npm run xxx` above is defined there. Electron projects use scripts like `"start": "electron ."`.
- **`main`:** the entry file. Electron reads this field to find its main process file.
- **`dependencies` vs `devDependencies`:** `rxjs` is needed at runtime, while `typescript` is only needed to build. When packaging Electron apps, **only `dependencies` ship inside the installer**, so putting things in the wrong section makes the app larger or breaks it.
- **`private: true`:** prevents accidentally publishing to npm.

## How each topic maps to Electron
| Phase 0 skill | Where you'll use it in Electron |
|---|---|
| `path.join(__dirname, ...)` | Locating `preload.js` and `index.html` in `main.ts` |
| `fs/promises` | File operations in the main process, called from Angular via IPC |
| `process.platform` / `env` | macOS vs Windows behaviour, dev vs production mode |
| `child_process` | Running external tools; dev scripts like `ng serve` + `electron` |
| CommonJS vs ESM | Main process module format; preload must be CommonJS |
| Promises / async | `ipcRenderer.invoke()` always returns a Promise |
| RxJS wrapping events | Turning `ipcRenderer.on(...)` into Observables in Angular services |
| Two tsconfigs | `electron/tsconfig.json` (Node) and Angular's tsconfig (browser) |
| Angular build | Loading `dist/<app>/browser/index.html` with the correct `baseHref` |

## Checkpoint
```powershell
npm run checkpoint                                   # summarise this Phase_0 folder
npm run checkpoint -- C:\Learn_electron              # summarise any folder
npm run checkpoint -- C:\Learn_electron out.json     # custom output file
```
Open `06-checkpoint/summary.json` to see the result.

**Extra challenge:** add a `--depth=N` CLI option and an `--ignore=name1,name2` option.
