const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('printApi', {
  printDialog: (options) => ipcRenderer.invoke('print:dialog', options),
  printers: () => ipcRenderer.invoke('print:printers'),
  pdfCurrent: (options) => ipcRenderer.invoke('pdf:current', options),
  pdfReport: (rows) => ipcRenderer.invoke('pdf:report', rows),
  openPdf: (file) => ipcRenderer.invoke('pdf:open', file),
});
