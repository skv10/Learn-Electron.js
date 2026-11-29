import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ElectronService } from './core/electron.service';
import { DocumentService } from './core/document.service';

@Component({
  selector: 'app-root',
  // Angular 22 defaults every component to OnPush. Pre-v22 apps (like the one
  // you'll migrate) use 'Default', now called 'Eager'. The root must be Eager
  // too, or change detection never reaches the Eager Zone.js page below it.
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <nav class="side">
      <div class="brand">Angular <span class="muted">in</span> Electron</div>
      <!-- PHASE 4: label only; the app is unchanged from Phase 3 -->
      <div class="muted phase">Phase 4 checkpoint · packaged</div>
      <div class="badge" [class.ok]="electron.isElectron" [class.warn]="!electron.isElectron">
        {{ electron.isElectron ? 'Running in Electron' : 'Running in a browser' }}
      </div>
      <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">1 · Where am I?</a>
      <a routerLink="/files" routerLinkActive="active">2 · Files (IPC + fallback)</a>
      <a routerLink="/zone" routerLinkActive="active">3 · Zone.js &amp; IPC</a>
      <a routerLink="/routing" routerLinkActive="active">4 · Routing &amp; baseHref</a>
      <a routerLink="/origin" routerLinkActive="active">5 · file:// vs http://</a>
      <a routerLink="/editor" routerLinkActive="active" class="phase3">6 · Checkpoint: Editor</a>
    </nav>
    <main class="content">
      <router-outlet />
    </main>
  `,
})
export class App {
  protected readonly electron = inject(ElectronService);
  // PHASE 3: root services are created LAZILY, on first inject(). Injecting
  // it here creates it at startup, so menu/tray commands are heard from the
  // first second, whatever page is open.
  protected readonly doc = inject(DocumentService);
}
