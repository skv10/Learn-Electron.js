import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, withHashLocation } from '@angular/router';
import { routes } from './app.routes';
import { useHashRouting } from './core/routing-mode';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Zone.js change detection, like most existing Angular apps.
    // This is what makes gotcha #3 (IPC callbacks outside the zone) bite.
    provideZoneChangeDetection({ eventCoalescing: true }),

    // Gotcha #1: routing under file://
    //   Electron → hash  index.html#/files  (survives reload under file://)
    //   Browser  → path  /files             (normal URLs for the website)
    // Routes, routerLink and router.navigate() are identical in both modes.
    // See core/routing-mode.ts for how the choice is made.
    useHashRouting ? provideRouter(routes, withHashLocation()) : provideRouter(routes),

    provideHttpClient(),
  ],
};
