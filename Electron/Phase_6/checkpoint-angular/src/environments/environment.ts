// Default build. In ELECTRON, use hash routing (index.html#/files), which
// survives a reload under file://. In a BROWSER, the app always uses normal
// path routing, whatever this says (see src/app/core/routing-mode.ts).
export const environment = {
  electronUsesHashRouting: true,
};
