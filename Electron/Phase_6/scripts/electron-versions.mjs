// =============================================================
// Where am I, Electron-wise? (lesson 05)
//
//   npm run electron:versions                    this project + checkpoint-angular
//   npm run electron:versions -- ..\Phase_4      any project folder
//
// Everything here is read from disk: no network. It answers the questions
// you need before an upgrade:
//   1. Which Electron does each project use, and which Chromium / Node / V8
//      does that Electron contain?
//   2. Which NATIVE modules (.node files) would need rebuilding or new
//      prebuilt binaries? Those are what usually breaks on an upgrade.
//   3. Which Electron versions are already in the local download cache?
// To see the newest version you'd ask the registry (`npm view electron
// dist-tags`), which is an online request, so this script doesn't.
// =============================================================
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const PHASE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const projects = process.argv.slice(2).length
  ? process.argv.slice(2).map((p) => path.resolve(p))
  : [PHASE, path.join(PHASE, 'checkpoint-angular')];

/** Ask the Electron binary itself (as plain Node, via ELECTRON_RUN_AS_NODE) for its versions. */
function bundledVersions(projectDir) {
  try {
    const exe = createRequire(path.join(projectDir, 'package.json'))('electron');
    const out = execFileSync(exe, ['-p', 'JSON.stringify(process.versions)'], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      encoding: 'utf8',
      timeout: 30_000,
    });
    return JSON.parse(out);
  } catch (err) {
    return { error: String(err.message).split('\n')[0] };
  }
}

/**
 * Packages the INSTALLED app contains: "dependencies" and everything they
 * depend on. (devDependencies like Angular's build tools contain .node
 * files too, but those run in your terminal's Node, never inside Electron.)
 */
function productionPackages(projectDir) {
  const seen = new Set();
  const visit = (name) => {
    if (seen.has(name)) return;
    const file = path.join(projectDir, 'node_modules', name, 'package.json');
    if (!fs.existsSync(file)) return; // e.g. an optional dependency for another OS
    seen.add(name);
    const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const dep of Object.keys({ ...pkg.dependencies, ...pkg.optionalDependencies })) visit(dep);
  };
  const root = JSON.parse(fs.readFileSync(path.join(projectDir, 'package.json'), 'utf8'));
  for (const dep of Object.keys(root.dependencies ?? {})) visit(dep);
  return seen;
}

/** *.node files in shipped packages = native modules compiled for one ABI. */
function nativeModules(projectDir) {
  const found = [];
  for (const pkg of productionPackages(projectDir)) {
    const files = fs
      .readdirSync(path.join(projectDir, 'node_modules', pkg), { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith('.node'))
      .map((e) => e.name);
    if (files.length) found.push({ pkg, files: [...new Set(files)] });
  }
  return found;
}

for (const dir of projects) {
  const pkgFile = path.join(dir, 'node_modules', 'electron', 'package.json');
  console.log(`\n■ ${dir}`);
  if (!fs.existsSync(pkgFile)) {
    console.log('  (no node_modules/electron: run npm install there first)');
    continue;
  }
  const declared = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  const range = declared.devDependencies?.electron ?? declared.dependencies?.electron;
  const installed = JSON.parse(fs.readFileSync(pkgFile, 'utf8')).version;
  const v = bundledVersions(dir);
  console.log(`  electron   ${installed}   (package.json asks for "${range}")`);
  if (v.error) console.log(`  could not start it: ${v.error}`);
  else console.log(`  contains   Chromium ${v.chrome} · Node ${v.node} · V8 ${v.v8} · NODE_MODULE_VERSION ${v.modules}`);

  const natives = nativeModules(dir);
  const shipped = [...productionPackages(dir)];
  console.log(`  shipped packages (dependencies + theirs): ${shipped.length ? shipped.join(', ') : 'none'}`);
  if (natives.length === 0) console.log("  native modules in them: none (an upgrade can't break a native build)");
  else {
    console.log('  native modules in them (check these on every Electron upgrade):');
    for (const n of natives) console.log(`    ${n.pkg.padEnd(24)} ${n.files.slice(0, 4).join(', ')}${n.files.length > 4 ? ', …' : ''}`);
  }
}

// The download cache: which versions could be installed without downloading?
const cache = path.join(process.env.LOCALAPPDATA ?? '', 'electron', 'Cache');
if (fs.existsSync(cache)) {
  const zips = fs
    .readdirSync(cache, { recursive: true })
    .map(String)
    .filter((f) => /electron-v[\d.]+-.*\.zip$/.test(f))
    .map((f) => path.basename(f).match(/electron-v([\d.]+)-(.*)\.zip/))
    .map(([, version, platform]) => `${version} (${platform})`);
  console.log(`\n■ Electron downloads cached in ${cache}:\n  ${zips.join('\n  ') || 'none'}`);
}

console.log(`
■ The rules to remember (lesson 05)
  - A new Electron MAJOR comes out about every 8 weeks, each with a newer Chromium.
  - Only the latest 3 majors get fixes, including Chromium security fixes.
    So a version is out of support about 6 months after it came out.
  - The newest version is an online question: npm view electron dist-tags
    (or https://releases.electronjs.org). Ask before you run it here.`);
