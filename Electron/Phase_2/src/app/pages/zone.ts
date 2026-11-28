// =============================================================
// Lesson 3 (gotcha #3): Zone.js and IPC pushes.
//
// Zone.js makes Angular re-render after clicks, timers, HTTP, Promises...
// because it PATCHES those browser APIs. It does NOT know about Electron
// IPC: the callback from webContents.send is called by the preload, in a
// different JavaScript world, through a path Zone.js never patched.
// So the callback runs OUTSIDE Angular's zone and nobody tells Angular to
// re-render.
//
// Pick a strategy below and watch the clock. Only ONE runs at a time,
// because any change detection anywhere would refresh the frozen one too
// (that's also why clicking any button "un-freezes" it for a moment).
// =============================================================
import { ChangeDetectionStrategy, Component, NgZone, OnDestroy, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { ElectronService } from '../core/electron.service';

type Strategy = 'off' | 'raw' | 'zone' | 'signal' | 'observable';

@Component({
  selector: 'app-zone',
  // ⚠ Angular 22 made OnPush the DEFAULT. Apps written before v22 (probably
  // yours) use the old 'Default' strategy, renamed 'Eager'. We set Eager here
  // so this page behaves like your existing components. See 🧪 TRY IT 3.
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <h1>3 · Zone.js &amp; IPC pushes</h1>
    <p class="sub">main.ts sends <code>clock:tick</code> every second via <code>webContents.send</code>. How does the component show it?</p>

    <div class="card">
      <div class="row">
        <button [class.secondary]="strategy !== 'raw'" (click)="use('raw')">A. Plain field, no zone ❌</button>
        <button [class.secondary]="strategy !== 'zone'" (click)="use('zone')">B. NgZone.run()</button>
        <button [class.secondary]="strategy !== 'signal'" (click)="use('signal')">C. signal.set()</button>
        <button [class.secondary]="strategy !== 'observable'" (click)="use('observable')">D. Service Observable ✅</button>
        <button class="danger" (click)="use('off')">Stop</button>
      </div>

      <p class="big mono">{{ strategy === 'signal' ? timeSignal() : time }}</p>

      <table>
        <tr><th>Active strategy</th><td class="mono">{{ strategy }}</td></tr>
        <tr><th>NgZone.isInAngularZone() inside the IPC callback</th>
          <td class="mono" [class.err]="insideZone === false" [class.ok]="insideZone === true">{{ insideZone ?? '(no tick yet)' }}</td></tr>
      </table>
      <div class="row" style="margin-top:10px">
        <button class="secondary" (click)="doNothing()">Do nothing (just a click)</button>
        <span class="muted">In mode A, click this: the clock jumps to the right time, because a click DOES trigger change detection.</span>
      </div>
    </div>

    <div class="card explain">
      <p><b>A.</b> Ticks arrive (see DevTools console) but the screen is frozen. The field changes; Angular doesn't know.</p>
      <p><b>B.</b>&nbsp;<code>zone.run(() =&gt; this.time = t)</code> re-enters the zone, and leaving it triggers change detection.</p>
      <p><b>C.</b> Setting a signal that a template reads schedules a render even outside the zone (Angular 18+). This is also how <b>zoneless</b> apps work.</p>
      <p><b>D.</b> What you should ship: <code>ElectronService.clock$</code> does the <code>zone.run</code> once, for everyone, and unsubscribing removes the IPC listener.</p>
      <p><b>Angular 22 note:</b> this page is marked <code>Eager</code> to behave like pre-v22 components. New components default to <b>OnPush</b>, where only C keeps working. Signals work in every setup.</p>
      <p class="muted">In a browser (<code>npm run web</code>) all four work. The fallback uses setInterval, which Zone.js DOES patch. That difference is the whole lesson.</p>
    </div>

    <h2>Progress pushes through an Observable</h2>
    <div class="card">
      <div class="row">
        <button (click)="startExport()" [disabled]="!electron.isElectron">Start export</button>
        <progress [value]="percent" max="100"></progress>
        <span class="mono">{{ percent }}%</span>
        <span class="muted">{{ exportStatus }}</span>
      </div>
      <p class="muted">These are plain fields (not signals) and they update fine, because <code>exportProgress()</code> in the service wraps each push in <code>zone.run</code>.</p>
    </div>
  `,
})
export class ZonePage implements OnDestroy {
  protected readonly electron = inject(ElectronService);
  private readonly zone = inject(NgZone);

  protected strategy: Strategy = 'off';
  protected time = '--:--:--';
  protected readonly timeSignal = signal('--:--:--');
  protected insideZone: boolean | null = null;

  protected percent = 0;
  protected exportStatus = '';

  private stopClock: (() => void) | null = null;
  private exportSub: Subscription | null = null;

  protected use(strategy: Strategy): void {
    this.stopClock?.();
    this.stopClock = null;
    this.strategy = strategy;
    this.time = '--:--:--';
    this.timeSignal.set('--:--:--');
    this.insideZone = null;

    switch (strategy) {
      case 'raw':
        this.stopClock = this.electron.onClockTickRaw((t) => {
          this.insideZone = NgZone.isInAngularZone();
          console.log(`[A] tick ${t}  inAngularZone=${this.insideZone}`);
          this.time = t; // ❌ changes the field, but nothing re-renders
        });
        break;

      case 'zone':
        this.stopClock = this.electron.onClockTickRaw((t) => {
          this.insideZone = NgZone.isInAngularZone();
          this.zone.run(() => (this.time = t)); // ✅ re-enter the zone
        });
        break;

      case 'signal':
        this.stopClock = this.electron.onClockTickRaw((t) => {
          this.insideZone = NgZone.isInAngularZone();
          this.timeSignal.set(t); // ✅ signals notify Angular themselves
        });
        break;

      case 'observable': {
        // The service already did zone.run, so a plain field is fine here.
        const sub = this.electron.clock$.subscribe((t) => {
          this.insideZone = NgZone.isInAngularZone();
          this.time = t;
        });
        this.stopClock = () => sub.unsubscribe();
        break;
      }
    }
  }

  /** A click handler that changes nothing. The click alone makes Zone.js run change detection. */
  protected doNothing(): void {}

  protected startExport(): void {
    this.exportSub?.unsubscribe();
    this.percent = 0;
    this.exportStatus = 'exporting...';
    this.exportSub = this.electron.exportProgress().subscribe({
      next: (p) => (this.percent = p),
      complete: () => (this.exportStatus = 'done ✔'),
      error: (e) => (this.exportStatus = String(e)),
    });
  }

  ngOnDestroy(): void {
    // Forget this and the IPC listener lives on after you leave the page.
    this.stopClock?.();
    this.exportSub?.unsubscribe();
  }
}

// 🧪 TRY IT
// 1. Mode A: open DevTools (Ctrl+Shift+I). Ticks are logged every second,
//    yet the screen is frozen. Click "Do nothing". Explain what you see.
// 2. Delete this.stopClock?.() from ngOnDestroy, pick mode A, then switch
//    pages 3 times (coming back to this page and picking A each time).
//    How many "[A] tick" logs per second now? Why?
// 3. Delete the changeDetection: Eager line (so the page is OnPush, the
//    Angular 22 default). Now B and D freeze too, and only C works. Why?
//    OnPush only re-renders on inputs, events inside it, async pipe,
//    markForCheck() or SIGNALS. zone.run() runs change detection, but it
//    skips OnPush components nobody marked dirty. Lesson: in new code, put
//    IPC data into signals (e.g. toSignal(electron.clock$)).
// 4. Convert the page to signals only (no plain fields) and remove every
//    zone.run. Does it still work? That's a preview of zoneless Angular.
