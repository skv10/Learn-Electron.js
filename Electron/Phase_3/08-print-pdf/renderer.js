const p = window.printApi;
const out = '#out';
let lastPdf = null;

// ---------- The invoice lines ----------
const LINES = [
  ['Electron course licence', 1, 4999],
  ['Angular migration workshop (hours)', 6, 1500],
  ['Code-signing certificate', 1, 9500],
  ['Support plan (months)', 3, 2000],
];
const money = (n) => `₹${n.toLocaleString('en-IN')}`;
ui.$('#lines').innerHTML = LINES.map(([item, qty, price]) => `<tr><td>${item}</td><td>${qty}</td><td>${money(price)}</td><td>${money(qty * price)}</td></tr>`).join('');
ui.$('#total').textContent = money(LINES.reduce((s, [, q, pr]) => s + q * pr, 0));

// ---------- Options ----------
const options = () => ({
  pageSize: ui.$('#o-page').value,
  landscape: ui.$('#o-landscape').checked,
  printBackground: ui.$('#o-bg').checked,
  headerFooter: ui.$('#o-hf').checked,
});

function remember(result) {
  if (result?.file) {
    lastPdf = result.file;
    ui.$('#open-last').disabled = false;
  }
  return result ?? 'cancelled';
}

ui.$('#print').addEventListener('click', () => ui.run(out, 'print', () => p.printDialog(options())));
ui.$('#pdf').addEventListener('click', () => ui.run(out, 'PDF of this page', async () => remember(await p.pdfCurrent(options()))));
ui.$('#printers').addEventListener('click', () => ui.run(out, 'printers', () => p.printers()));
ui.$('#report').addEventListener('click', () =>
  ui.run(out, 'hidden-window report', async () => remember(await p.pdfReport(Number(ui.$('#rows').value)))),
);
ui.$('#open-last').addEventListener('click', () => ui.run(out, 'open PDF', () => p.openPdf(lastPdf)));
