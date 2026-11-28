// =============================================================
// Pretend this code was injected by an attacker. Every attempt
// should end in a "blocked" message.
// =============================================================
const $ = (id) => document.getElementById(id);

function show(id, text, cls = '') {
  $(id).textContent = text; // textContent, never innerHTML with untrusted data
  $(id).className = `out ${cls}`;
}

async function attempt(outId, fn) {
  try {
    show(outId, `Allowed: ${await fn()}`, 'ok');
  } catch (err) {
    show(outId, `🛡️ Blocked: ${err.message}`, 'warn');
  }
}

// Attack 1
$('atk-node').addEventListener('click', () => {
  const lines = [
    `typeof require        = ${typeof require}`,
    `typeof process        = ${typeof process}`,
    `typeof window.secureApi = ${typeof window.secureApi} (only 2 narrow functions)`,
    `keys: ${Object.keys(window.secureApi).join(', ')}`,
  ];
  try {
    require('fs');
  } catch (err) {
    lines.push(`require('fs') -> ${err.name}: ${err.message}`);
  }
  show('out-node', '🛡️ ' + lines.join('\n'), 'warn');
});

// Attack 2
$('read-ok').addEventListener('click', () => attempt('out-read', () => window.secureApi.readSafeFile('welcome.txt')));
$('atk-traversal').addEventListener('click', () => attempt('out-read', () => window.secureApi.readSafeFile('../main.js')));
$('atk-abs').addEventListener('click', () => attempt('out-read', () => window.secureApi.readSafeFile('C:\\Windows\\win.ini')));

// Attack 3
$('link-ok').addEventListener('click', () => attempt('out-link', () => window.secureApi.openLink('https://www.electronjs.org/docs/latest/tutorial/security')));
$('atk-file-url').addEventListener('click', () => attempt('out-link', () => window.secureApi.openLink('file:///C:/Windows/System32/calc.exe')));
$('atk-lookalike').addEventListener('click', () => attempt('out-link', () => window.secureApi.openLink('https://github.com.evil.io/steal')));

// Attack 4 (the <a href> navigation is blocked in main.js 'will-navigate')
$('atk-nav').addEventListener('click', () => show('out-nav', '🛡️ Navigation attempted. Did the page change? Check the terminal.', 'warn'));
$('atk-popup').addEventListener('click', () => {
  const popup = window.open('https://example.com');
  show('out-nav', `🛡️ window.open returned ${popup}. No window opened.`, 'warn');
});

// Attack 5: CSP reports violations through this DOM event
const violations = [];
document.addEventListener('securitypolicyviolation', (e) => {
  violations.push(`CSP blocked ${e.violatedDirective} (${e.blockedURI || 'inline'})`);
  show('out-xss', '🛡️ ' + violations.join('\n'), 'warn');
});
$('atk-xss').addEventListener('click', () => {
  violations.length = 0;
  // Classic XSS payload: the onerror attribute is inline JavaScript
  const div = document.createElement('div');
  div.innerHTML = '<img src="x" onerror="document.title=\'HACKED\'">';
  document.body.appendChild(div);
  try {
    eval('document.title = "HACKED"');
  } catch (err) {
    violations.push(`eval() -> ${err.name}`);
    show('out-xss', '🛡️ ' + violations.join('\n'), 'warn');
  }
});

// Attack 6
$('atk-perm').addEventListener('click', () => {
  navigator.geolocation.getCurrentPosition(
    (pos) => show('out-perm', `Allowed?! ${pos.coords.latitude}`, 'err'),
    (err) => show('out-perm', `🛡️ Blocked: ${err.message} (code ${err.code})`, 'warn')
  );
});
