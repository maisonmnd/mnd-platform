// @ts-nocheck
/* Le décor du navigateur, posé AVANT que la synchronisation ne s'éveille. */
import './faux-stockage';
const g = globalThis as any;
g.location = g.window.location;
g.history = g.window.history = { replaceState() {}, state: null };
g.sessionStorage ??= g.localStorage;
g.window.localStorage = g.localStorage;
g.window.sessionStorage = g.sessionStorage;
g.window.matchMedia = () => ({ matches: false, addEventListener() {} });
g.window.setTimeout = setTimeout;
g.window.setInterval = setInterval;
export {};
