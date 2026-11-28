# 05 - Angular Build System (what Electron needs from it)

Run these on **your real Angular project**, or on a scratch app:

```powershell
npm install -g @angular/cli
ng new scratch-app --routing --style=scss --ssr=false
cd scratch-app
```

## Exercise 1: Find the build output
```powershell
ng build
```
- Open `dist/`. In Angular 17+ the files are in **`dist/<app-name>/browser/`**.
- Electron's main process will load `dist/<app-name>/browser/index.html`.
- 📝 Write down the exact path for your project. You'll need it in Phase 2.

## Exercise 2: Read `angular.json`
Find these keys under `projects.<app>.architect.build`:

| Key | What it means for Electron |
|---|---|
| `builder` | `@angular/build:application` (or `@angular-devkit/build-angular:application`) is the modern builder |
| `options.outputPath` | Where `ng build` writes files. Electron must point here. |
| `options.baseHref` | Must be `./` when Electron loads from `file://` |
| `configurations.production` / `development` | Build modes, selected with `ng build -c development` |

## Exercise 3: The `baseHref` problem (do this, it's the #1 issue)
1. Run `ng build`.
2. Double-click `dist/<app>/browser/index.html` to open it straight from disk (`file://`).
3. ❌ You get a **blank page**. Open DevTools (F12): scripts fail to load because `<base href="/">` points to the drive root.
4. Rebuild with `ng build --base-href ./` and open it again.
5. ✅ The app loads. That's what Electron will see too.

## Exercise 4: The routing problem
1. With the `./` build, navigate to a route and press **F5** to refresh.
2. ❌ It breaks, because `file:///.../about` doesn't exist on disk.
3. Fix: in `app.config.ts`:
   ```ts
   provideRouter(routes, withHashLocation())
   ```
4. Rebuild. URLs become `index.html#/about` and refreshing works.

## Exercise 5: Environments
- Generate environment files: `ng generate environments`
- Add a flag: `export const environment = { production: false, desktop: true };`
- See how `fileReplacements` in `angular.json` swaps these per configuration.
- Later you can add an `electron` configuration that sets `baseHref: "./"` automatically.

## Exercise 6: Dev server
```powershell
ng serve
```
- The app runs at `http://localhost:4200`. In dev mode Electron loads **this URL** instead of the file, so you get live reload.

## ✅ Done when you can answer
1. Where is my app's built `index.html`?
2. Why does `file://` need `baseHref: "./"`?
3. Why do routes need hash location (or a custom protocol) in Electron?
4. Which URL does Electron load in dev mode, and which file in production?
