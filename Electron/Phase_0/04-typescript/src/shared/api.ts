// Code shared by BOTH targets: types only, no Node or DOM APIs.
// In Electron this is where you define the contract between
// main process and Angular (the shape of window.electronAPI).

export interface FileInfo {
  name: string;
  sizeBytes: number;
  isDirectory: boolean;
}

export interface DesktopApi {
  listFiles(folder: string): Promise<FileInfo[]>;
  getPlatform(): string;
}
