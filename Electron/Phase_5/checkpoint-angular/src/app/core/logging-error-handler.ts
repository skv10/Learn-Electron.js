// =============================================================
// PHASE 5 · every error Angular sees → the log file.
//
// Angular sends uncaught errors to ErrorHandler: errors in templates, in
// event handlers, in RxJS subscriptions without an error callback, and
// (thanks to provideBrowserGlobalErrorListeners() in app.config.ts) window
// 'error' and 'unhandledrejection' events too.
// The default ErrorHandler only prints to the DevTools console, which your
// users never open. This one ALSO writes to main.log.
// =============================================================
import { ErrorHandler, Injectable, inject } from '@angular/core';
import { LoggerService } from './logger.service';

@Injectable()
export class LoggingErrorHandler extends ErrorHandler {
  private readonly logger = inject(LoggerService);

  override handleError(error: unknown): void {
    try {
      this.logger.error('uncaught error', error);
    } catch {
      // Never let logging throw from inside the error handler.
    }
    super.handleError(error); // keep the red text in DevTools too
  }
}
