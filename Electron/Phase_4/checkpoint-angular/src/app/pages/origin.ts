// =============================================================
// Lesson 5 (gotcha #5): file:// is not a website.
//
// Your Angular app was written for https://your-site. Under file:// the
// page has no real ORIGIN, and some web features quietly change:
//   - cookies are NOT stored (session cookies = how many apps log in)
//   - root-relative API calls like '/api/users' go to the C: drive
//   - the Origin header your backend sees is "null", so CORS rules don't match
//   - OAuth redirect URIs can't point back at file://
// Relative files from your own build (config.json, i18n/en.json) DO load:
// Electron lets file:// pages read files next to them. Plain Chrome wouldn't.
//
// Press "Run checks" in each mode (npm start / prod / prod:protocol / web).
// =============================================================
import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

interface Check {
  name: string;
  result: string;
  ok: boolean;
}

@Component({
  selector: 'app-origin',
  template: `
    <h1>5 · file:// vs http://</h1>
    <p class="sub">Same code, different behaviour depending on how main.ts loaded the page.</p>

    <div class="card">
      <div class="row">
        <button (click)="run()">Run checks</button>
        <span class="muted">Then run them again in another mode and compare.</span>
      </div>
      @if (checks().length) {
        <table style="margin-top:10px">
          @for (c of checks(); track c.name) {
            <tr><th>{{ c.name }}</th><td class="mono" [class.ok]="c.ok" [class.err]="!c.ok">{{ c.result }}</td></tr>
          }
        </table>
      }
    </div>

    <div class="card explain">
      <p><b>What to take to your real project:</b></p>
      <p>1. List every relative <code>HttpClient</code> call (config, translations, mock data). Check each one under the mode you'll ship.</p>
      <p>2. Ask your backend team which <code>Origin</code> values CORS allows. <code>null</code> (file://) and <code>app://bundle</code> are usually not on the list.</p>
      <p>3. If login uses cookies, test it in Electron early. If it uses an OAuth redirect, the redirect can't land on file://. The usual fix is a system-browser login with a deep link or a loopback redirect (Phase 3).</p>
      <p>4. A custom protocol (<code>npm run prod:protocol</code>) gives the page a real origin (<code>app://bundle</code>), but notice what it does NOT fix: cookies and <code>/api/...</code> URLs. Desktop apps usually send API calls to a full <code>https://</code> URL with a token header, not a cookie.</p>
    </div>
  `,
})
export class OriginPage {
  private readonly http = inject(HttpClient);
  protected readonly checks = signal<Check[]>([]);

  async run(): Promise<void> {
    const results: Check[] = [];
    results.push({ name: 'location.protocol', result: location.protocol, ok: true });
    // file:// has no real origin: Chromium shows "file://" here and sends
    // "Origin: null" to servers. Your backend's CORS list won't contain that.
    const realOrigin = !['null', 'file://'].includes(location.origin);
    results.push({ name: 'location.origin', result: location.origin, ok: realOrigin });

    // Where does a root-relative API call go? In dev you probably proxy
    // /api to the backend. In Electron there is no proxy, and under file://
    // the call goes to your C: drive. Use full URLs from an environment file.
    const apiUrl = new URL('/api/users', document.baseURI).href;
    results.push({
      name: "http.get('/api/users') would request",
      result: apiUrl,
      ok: apiUrl.startsWith('http'),
    });
    results.push({ name: 'isSecureContext', result: String(window.isSecureContext), ok: window.isSecureContext });

    // Cookies: write one, read it back.
    const value = String(Date.now());
    document.cookie = `phase2_test=${value}; path=/`;
    const cookieOk = document.cookie.includes(`phase2_test=${value}`);
    results.push({
      name: 'document.cookie (write, read back)',
      result: cookieOk ? 'stored ✔' : `NOT stored (document.cookie = "${document.cookie}")`,
      ok: cookieOk,
    });

    // localStorage: usually works everywhere, but it's per-origin, so data
    // saved under file:// is NOT visible under app:// and vice versa.
    try {
      localStorage.setItem('phase2_test', value);
      results.push({ name: 'localStorage', result: 'works ✔ (but it is per origin)', ok: true });
    } catch (err) {
      results.push({ name: 'localStorage', result: String(err), ok: false });
    }

    // HttpClient GET of a relative URL: public/config.json is copied to dist.
    try {
      const config = await firstValueFrom(this.http.get<{ apiBaseUrl: string }>('config.json'));
      results.push({ name: "HttpClient.get('config.json')", result: `loaded ✔ apiBaseUrl=${config.apiBaseUrl}`, ok: true });
    } catch (err: unknown) {
      const e = err as { message?: string };
      results.push({ name: "HttpClient.get('config.json')", result: `FAILED: ${e.message ?? String(err)}`, ok: false });
    }

    // fetch() of the same file.
    try {
      const res = await fetch('config.json');
      results.push({ name: "fetch('config.json')", result: `HTTP ${res.status} ✔`, ok: res.ok });
    } catch (err) {
      results.push({ name: "fetch('config.json')", result: `FAILED: ${String(err)}`, ok: false });
    }

    this.checks.set(results);
  }
}

// 🧪 TRY IT
// 1. Fill in this table for all 4 modes before you look at main.ts again:
//    which checks fail under file://? Which does app:// fix?
// 2. Your real app: search it for `http.get('assets/` and `withCredentials`.
//    Each hit is something to test in Electron.
