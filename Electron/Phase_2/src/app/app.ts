import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ElectronService } from './core/electron.service';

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
      <div class="badge" [class.ok]="electron.isElectron" [class.warn]="!electron.isElectron">
        {{ electron.isElectron ? 'Running in Electron' : 'Running in a browser' }}
      </div>
      <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">1 · Where am I?</a>
      <a routerLink="/files" routerLinkActive="active">2 · Files (IPC + fallback)</a>
      <a routerLink="/zone" routerLinkActive="active">3 · Zone.js &amp; IPC</a>
      <a routerLink="/routing" routerLinkActive="active">4 · Routing &amp; baseHref</a>
      <a routerLink="/origin" routerLinkActive="active">5 · file:// vs http://</a>
    </nav>
    <main class="content">
      <router-outlet />
    </main>
  `,
})
export class App {
  protected readonly electron = inject(ElectronService);
}
