import 'fake-indexeddb/auto';

// A minimal Storage-like fake so components that call getTheme() or getLocale()
// can mount in unit tests. Neither environment we run provides a usable one:
// happy-dom exposes no localStorage at all, and Node 22+ defines a global that
// throws on first use unless --localstorage-file was passed.
//
// Assigned unconditionally, and deliberately without probing first. Node 22+
// defines globalThis.localStorage as a lazy accessor whose *getter* emits an
// ExperimentalWarning, so merely asking `typeof localStorage` printed a line of
// noise on every worker process of every test run — including under happy-dom,
// where globalThis IS the Window, so even `window.localStorage` reached Node's
// accessor. Assignment goes through the setter and is silent.
//
// `'localStorage' in globalThis` looks like the fix and is a trap: it reports
// true on Node 22+ for a global that is non-functional without a configured
// file, so guarding on it would skip installing the fake exactly when it is
// still needed. Reported by a downstream app that had tried it.
//
// Tests needing isolation (theme.test.js, strings.test.js) override this with
// vi.stubGlobal per test.
const store = {};
globalThis.localStorage = {
  getItem:    k      => store[k] ?? null,
  setItem:    (k, v) => { store[k] = String(v); },
  removeItem: k      => { delete store[k]; },
  clear:      ()     => { Object.keys(store).forEach(k => delete store[k]); },
};
