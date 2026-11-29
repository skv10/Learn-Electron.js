// =============================================================
// Lesson 4 (gotchas #1 and #2): routing and baseHref under file://
//
// Path routing: the router changes the URL to /routing/detail/2. Fine
// until you RELOAD: under file:// the browser then looks for a file
// called C:/routing/detail/2 on disk. There isn't one.
// Hash routing: the URL is index.html#/routing/detail/2. Everything after
// # stays in the page, so a reload still opens index.html.
// =============================================================
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { useHashRouting } from '../core/routing-mode';

@Component({
  selector: 'app-routing',
  imports: [RouterLink, RouterOutlet],
  template: `
    <h1>4 · Routing &amp; baseHref</h1>
    <p class="sub">Open a detail page, then press <b>Ctrl+R</b> (or the reload button). Does the app come back?</p>

    <div class="card">
      <table>
        <tr><th>Routing strategy (core/routing-mode.ts)</th>
          <td class="mono">{{ hash ? 'hash (withHashLocation)' : 'path (PathLocationStrategy)' }}</td></tr>
        <tr><th>router.url</th><td class="mono">{{ routerUrl() }}</td></tr>
        <tr><th>location.href</th><td class="mono">{{ href() }}</td></tr>
        <tr><th>&lt;base href&gt;</th><td class="mono">{{ baseHref }}</td></tr>
      </table>
      <div class="row" style="margin-top:10px">
        <a class="button-like" routerLink="detail/1">Detail 1</a>
        <a class="button-like" routerLink="detail/2">Detail 2</a>
        <a class="button-like" routerLink="detail/3">Detail 3</a>
        <button class="secondary" (click)="reload()">Reload page (Ctrl+R)</button>
      </div>
    </div>

    <router-outlet />

    <div class="card explain">
      <p><b>Try these five builds</b> (commands in README):</p>
      <p><code>npm run prod</code>: hash routing + <code>&lt;base href=""&gt;</code> + file:// → reload works ✅</p>
      <p><code>npm run break:hashreload</code>: hash routing + <code>&lt;base href="./"&gt;</code> → the app works, but reload fails ❌</p>
      <p><code>npm run break:routing</code>: path routing + file:// → reload shows an error page ❌</p>
      <p><code>npm run break:basehref</code>: <code>&lt;base href="/"&gt;</code> + file:// → white screen before Angular even starts ❌</p>
      <p><code>npm run prod:protocol</code>: path routing + app:// with SPA fallback → reload works ✅</p>
    </div>
  `,
})
export class RoutingPage {
  private readonly router = inject(Router);
  protected readonly hash = useHashRouting;
  protected readonly baseHref = document.querySelector('base')?.getAttribute('href') ?? '(none)';

  private readonly nav$ = this.router.events.pipe(filter((e) => e instanceof NavigationEnd));
  protected readonly routerUrl = toSignal(this.nav$.pipe(map(() => this.router.url)), {
    initialValue: this.router.url,
  });
  protected readonly href = toSignal(this.nav$.pipe(map(() => location.href)), {
    initialValue: location.href,
  });

  protected reload(): void {
    location.reload();
  }
}

@Component({
  selector: 'app-routing-detail',
  template: `
    <div class="card">
      <h2 style="margin-top:0">Detail #{{ id() }}</h2>
      <p>This is a child route. Now reload the page.</p>
    </div>
  `,
})
export class RoutingDetailPage {
  protected readonly id = toSignal(inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('id'))));
}

// 🧪 TRY IT
// 1. Run `npm run break:basehref`: a white screen, and NOTHING in the
//    terminal. Press Ctrl+Shift+I → Console / Network. Which file URL is it
//    trying to load main-XXXX.js from? Why that path?
// 2. Run `npm run break:hashreload` (<base href="./">). Navigating works,
//    but watch location.href in the table: index.html has disappeared from
//    it. Reload. Why does "./" + "#/routing" lose index.html? (Hint: a
//    relative URL in history.pushState is resolved against <base href>,
//    not against the current page.)
// 3. Run `npm run break:routing`, open Detail 2, reload. Read the
//    did-fail-load line main.ts prints in the terminal. Then do the same with `npm run prod:protocol`. What in main.ts
//    makes the difference?
