// =============================================================
// EXERCISE 08: PRINTING + PDF
// Run: npm run print
//
// You learn:
//   1. webContents.print(): the system print dialog for the CURRENT page
//   2. getPrintersAsync(): which printers exist, which is the default
//   3. webContents.printToPDF(): page size, margins, landscape, background
//      colours, header/footer with page numbers, and saving the result
//   4. The "hidden window" pattern: render a separate REPORT page that the
//      user never sees, turn it into a PDF, throw the window away
//   5. Print CSS (@media print) decides what ends up on paper
// =============================================================
const { app, ipcMain, dialog, shell, BrowserWindow } = require('electron');
const fsp = require('fs/promises');
const path = require('path');
const { createSecureWindow, assertTrusted } = require('../shared/window');

let mainWindow;

// ---------- 1. Print dialog ----------
ipcMain.handle('print:dialog', (event, options = {}) => {
  assertTrusted(event);
  return new Promise((resolve) => {
    // The callback-style API: wrap it in a Promise so the page can await it.
    event.sender.print(
      {
        silent: false, // show the dialog. silent: true prints straight to a printer, no questions asked
        printBackground: Boolean(options.printBackground),
        landscape: Boolean(options.landscape),
      },
      (success, failureReason) => resolve(success ? 'sent to the printer (or saved, for "Microsoft Print to PDF")' : `not printed: ${failureReason}`),
    );
  });
});

// ---------- 2. Printers ----------
ipcMain.handle('print:printers', async (event) => {
  assertTrusted(event);
  const printers = await event.sender.getPrintersAsync();
  return printers.map((p) => ({ name: p.name, displayName: p.displayName, isDefault: p.isDefault ?? p.options?.['printer-is-default'] === 'true' }));
});

// ---------- 3. PDF of the current page ----------
/** printToPDF options the page may choose. Everything else is fixed here. */
function pdfOptions(o = {}) {
  return {
    pageSize: ['A4', 'Letter', 'A3'].includes(o.pageSize) ? o.pageSize : 'A4',
    landscape: Boolean(o.landscape),
    printBackground: Boolean(o.printBackground), // without it, background colours vanish
    margins: { top: 0.6, bottom: 0.6, left: 0.5, right: 0.5 }, // inches
    displayHeaderFooter: Boolean(o.headerFooter),
    // Chromium fills these special classes in: date, title, url, pageNumber, totalPages.
    // Inline styles only, and the default font size is tiny, so set one.
    headerTemplate: `<div style="font-size:8px;width:100%;padding:0 0.5in;color:#888;">
                       <span class="title"></span> · printed <span class="date"></span></div>`,
    footerTemplate: `<div style="font-size:8px;width:100%;text-align:right;padding:0 0.5in;color:#888;">
                       Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>`,
  };
}

/** Ask where to save, write the PDF, return the path (or null on cancel). */
async function savePdf(win, data, suggestedName) {
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Save PDF',
    defaultPath: path.join(app.getPath('documents'), suggestedName),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (canceled || !filePath) return null;
  await fsp.writeFile(filePath, data);
  return filePath;
}

ipcMain.handle('pdf:current', async (event, options) => {
  assertTrusted(event);
  const data = await event.sender.printToPDF(pdfOptions(options)); // a Buffer, nothing printed
  const file = await savePdf(BrowserWindow.fromWebContents(event.sender), data, 'invoice.pdf');
  return file ? { file, kb: Math.round(data.length / 1024) } : null;
});

// ---------- 4. Hidden-window report ----------
function fakeRows(count) {
  const items = ['Licence', 'Support hours', 'Training', 'Hosting', 'Consulting', 'Hardware'];
  return Array.from({ length: count }, (_, i) => ({
    n: i + 1,
    item: `${items[i % items.length]} #${Math.floor(i / items.length) + 1}`,
    qty: (i % 5) + 1,
    price: 25 + ((i * 37) % 400),
  }));
}

ipcMain.handle('pdf:report', async (event, rowCount) => {
  assertTrusted(event);
  const count = Math.min(Math.max(Number(rowCount) || 80, 1), 2000);
  const t0 = Date.now();

  // show: false → never on screen. It's a full Chromium page though, so
  // CSS, fonts, SVG charts… everything renders exactly as in a visible one.
  const reportWin = createSecureWindow(__dirname, { file: 'report.html', preload: 'report-preload.js', show: false, showOnReady: false });
  try {
    await new Promise((resolve, reject) => {
      reportWin.webContents.once('did-finish-load', resolve);
      reportWin.webContents.once('did-fail-load', (_e, code, desc) => reject(new Error(desc)));
    });
    // Hand the data to the page and wait until it says "rendered".
    const rendered = new Promise((resolve) => ipcMain.once('report:rendered', resolve));
    reportWin.webContents.send('report:data', { title: 'Sales report', generated: new Date().toLocaleString(), rows: fakeRows(count) });
    await rendered;

    const data = await reportWin.webContents.printToPDF({ ...pdfOptions({ printBackground: true, headerFooter: true }) });
    const file = await savePdf(BrowserWindow.fromWebContents(event.sender), data, `report-${count}-rows.pdf`);
    return file ? { file, rows: count, kb: Math.round(data.length / 1024), ms: Date.now() - t0 } : null;
  } finally {
    reportWin.destroy(); // always clean up hidden windows, or they pile up in memory
  }
});

ipcMain.handle('pdf:open', async (event, file) => {
  assertTrusted(event);
  if (typeof file !== 'string' || !file.toLowerCase().endsWith('.pdf')) throw new Error('Not a PDF path');
  const err = await shell.openPath(file); // opens in the default PDF viewer (often Edge)
  if (err) throw new Error(err);
  return 'opened';
});

app.whenReady().then(() => {
  mainWindow = createSecureWindow(__dirname, { title: 'Exercise 08: Print & PDF', width: 1000, height: 900 });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// 🧪 TRY IT
// 1. Make a PDF without "print backgrounds": where did the coloured table
//    header go? Browsers skip backgrounds when printing to save ink.
// 2. In invoice.css, delete the @media print block and make a PDF again.
//    The buttons and the options panel end up on paper.
// 3. Make a 500-row report. Open it: the table header repeats on every
//    page (thead { display: table-header-group } in report.css).
// 4. Silent printing (POS receipts, labels): call
//      event.sender.print({ silent: true, deviceName: '<name from the printer list>' })
//    Try it with "Microsoft Print to PDF" so you don't waste paper.
//    Silent printing skips the user's choice: only for kiosk-style apps.
// 5. Instead of a save dialog, put the PDF in app.getPath('temp') and open
//    it right away with shell.openPath: a "preview" button.
