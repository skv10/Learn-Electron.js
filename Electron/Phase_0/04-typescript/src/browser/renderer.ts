// "Renderer" side (think: Angular). It only knows the shared TYPES,
// never Node modules. In Electron, window.electronAPI is injected by
// the preload script.
import type { DesktopApi } from '../shared/api';

declare global {
  interface Window {
    electronAPI?: DesktopApi;
  }
}

export async function showFiles(folder: string): Promise<void> {
  if (!window.electronAPI) {
    document.body.textContent = 'Not running inside Electron';
    return;
  }
  const files = await window.electronAPI.listFiles(folder);
  document.body.textContent = files.map((f) => f.name).join(', ');
}

// 🧪 TRY IT: uncomment the next line and run `npm run build:browser`.
// You'll get an error because Node types are not available in the browser.
// import * as fs from 'fs';
