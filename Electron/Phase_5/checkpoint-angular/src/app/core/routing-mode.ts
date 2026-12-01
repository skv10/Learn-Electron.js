// =============================================================
// Decides ONCE, at startup, which routing style the app uses.
//
//   Browser (npm run web, a deployed website) → path:  /routing/detail/2
//   Electron (npm start, npm run prod)        → hash:  #/routing/detail/2
//
// How do we know we're in Electron this early? The preload script runs
// BEFORE any page script, so window.electronAPI already exists when
// Angular boots (same check as ElectronService.isElectron).
//
// The environment flag is an extra "allow hash" switch. Only the
// `pathrouting` build turns it off, so Electron uses path routing too.
// That build is for the custom-protocol demo (npm run prod:protocol) and
// the break:routing demo.
// =============================================================
import { environment } from '../../environments/environment';

const isElectron = typeof window !== 'undefined' && window.electronAPI !== undefined;

export const useHashRouting: boolean = isElectron && environment.electronUsesHashRouting;
