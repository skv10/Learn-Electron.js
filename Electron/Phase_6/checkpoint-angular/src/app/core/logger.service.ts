// =============================================================
// PHASE 5 · LoggerService: Angular's door to the log FILE.
//
// In Electron: window.__electronLog (from electron-log's preload) sends
//              each call over IPC to main, which writes <userData>\logs\main.log.
// In a browser: plain console, so `npm run web` still works (gotcha #4).
//
// Same rule as ElectronService: components never touch window.__electronLog
// themselves. One service = one place to mock in unit tests.
// =============================================================
import { Injectable } from '@angular/core';
import type { ElectronLogFunctions } from '../../global';

type Level = 'error' | 'warn' | 'info' | 'debug';

@Injectable({ providedIn: 'root' })
export class LoggerService {
  private readonly target: Pick<ElectronLogFunctions, Level> = window.__electronLog ?? console;

  /** true when lines go to the log file, false when they only go to the console. */
  readonly toFile = window.__electronLog !== undefined;

  error(message: string, ...details: unknown[]): void {
    this.write('error', message, details);
  }
  warn(message: string, ...details: unknown[]): void {
    this.write('warn', message, details);
  }
  info(message: string, ...details: unknown[]): void {
    this.write('info', message, details);
  }
  debug(message: string, ...details: unknown[]): void {
    this.write('debug', message, details);
  }

  private write(level: Level, message: string, details: unknown[]): void {
    // "(angular)" marks the lines that came from the page, the way main's
    // lines say "(main)". Errors become their stack: an Error object loses
    // its stack when it's copied over IPC.
    const safe = details.map((d) => (d instanceof Error ? (d.stack ?? d.message) : d));
    this.target[level](`(angular) ${message}`, ...safe);
  }
}
