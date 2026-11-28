// =============================================================
// 02 - RxJS basics (Angular's async toolkit)
// Why it matters for Electron: in Angular you'll wrap Electron calls in
// a service. Promises (invoke) convert to Observables with `from()`,
// and events pushed from main (webContents.send) become Observables
// you can subscribe to in components.
// Run: npm run rxjs
// =============================================================
const { Observable, from, of, interval, Subject } = require('rxjs');
const { map, filter, take, catchError, timeout } = require('rxjs/operators');

// Simulate window.electronAPI.readFile(...) which returns a Promise
const fakeIpcInvoke = (file) =>
  new Promise((resolve) => setTimeout(() => resolve(`contents of ${file}`), 100));

async function main() {
  // 1. Promise -> Observable with from()
  await new Promise((done) => {
    from(fakeIpcInvoke('notes.txt'))
      .pipe(map((text) => text.toUpperCase()))
      .subscribe({ next: (v) => console.log('1) from(promise):', v), complete: done });
  });

  // 2. Operators: filter + map + take
  await new Promise((done) => {
    interval(50)
      .pipe(
        filter((n) => n % 2 === 0),
        map((n) => `even ${n}`),
        take(3)
      )
      .subscribe({ next: (v) => console.log('2) interval    :', v), complete: done });
  });

  // 3. Wrapping an EVENT source as an Observable.
  //    This mirrors how you'll wrap ipcRenderer.on('update-progress', ...)
  const fakeEmitter = {
    listeners: [],
    on(cb) { this.listeners.push(cb); },
    off(cb) { this.listeners = this.listeners.filter((l) => l !== cb); },
    emit(v) { this.listeners.forEach((l) => l(v)); },
  };

  const progress$ = new Observable((subscriber) => {
    const handler = (value) => subscriber.next(value);
    fakeEmitter.on(handler);
    return () => {               // teardown runs on unsubscribe
      fakeEmitter.off(handler);  // <- prevents memory leaks!
      console.log('3) listener removed on unsubscribe');
    };
  });

  const sub = progress$.subscribe((p) => console.log(`3) progress    : ${p}%`));
  [25, 50, 100].forEach((p) => fakeEmitter.emit(p));
  sub.unsubscribe();

  // 4. Subject - push values manually (useful inside Angular services)
  const status$ = new Subject();
  status$.subscribe((s) => console.log('4) subject     :', s));
  status$.next('connected');
  status$.next('saving...');
  status$.complete();

  // 5. Error handling + timeout
  await new Promise((done) => {
    from(new Promise((r) => setTimeout(r, 500)))
      .pipe(
        timeout(100),
        catchError((err) => of(`fallback value (${err.name})`))
      )
      .subscribe({ next: (v) => console.log('5) catchError  :', v), complete: done });
  });
}

main();
