// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { defineStrings, setLocale, getLocale, t, reset, _snapshot, _restore } from './strings.js';
import { guardSingleton } from './test-helpers.js';

const _ls = (() => {
  let store = {};
  return {
    getItem: k => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
    clear: () => { store = {}; },
  };
})();

// Under vitest `isolate: false`, _locales is shared with every other test file in the
// worker. A consuming app's `app/strings.js` may have already registered real strings
// as a module-load side effect before this file runs — snapshot/restore around the whole
// suite so this file's reset()/defineStrings() calls never leak past it.
guardSingleton(_snapshot, _restore);

beforeEach(() => {
  vi.stubGlobal('localStorage', _ls);
  _ls.clear();
  reset();
});

afterEach(() => {
  reset();
});

describe('defineStrings / t', () => {
  it('returns key when no string registered', () => {
    expect(t('missing.key')).toBe('missing.key');
  });

  it('resolves English strings by default', () => {
    defineStrings({ 'foo.bar': 'Hello' });
    expect(t('foo.bar')).toBe('Hello');
  });

  it('registers strings for a specific locale', () => {
    defineStrings({ 'foo.bar': 'Hello' });
    defineStrings({ 'foo.bar': 'Bonjour' }, 'fr');
    setLocale('fr');
    expect(t('foo.bar')).toBe('Bonjour');
  });

  it('falls back to English when key missing in active locale', () => {
    defineStrings({ 'foo.bar': 'Hello', 'foo.only-en': 'Only English' });
    defineStrings({ 'foo.bar': 'Bonjour' }, 'fr');
    setLocale('fr');
    expect(t('foo.only-en')).toBe('Only English');
  });

  it('falls back to key when missing in all locales', () => {
    setLocale('fr');
    expect(t('totally.missing')).toBe('totally.missing');
  });

  it('substitutes params into {placeholders}', () => {
    defineStrings({ 'foo.tpl': 'Hello {name}, you have {count} items' });
    expect(t('foo.tpl', { name: 'Alice', count: 3 })).toBe('Hello Alice, you have 3 items');
  });

  it('leaves unreplaced placeholder when param is missing', () => {
    defineStrings({ 'foo.tpl': 'Export {year}' });
    expect(t('foo.tpl', {})).toBe('Export {year}');
  });

  it('returns string unchanged when params is omitted', () => {
    defineStrings({ 'foo.plain': 'No placeholders' });
    expect(t('foo.plain')).toBe('No placeholders');
  });
});

describe('setLocale / getLocale', () => {
  it('defaults to en', () => {
    expect(getLocale()).toBe('en');
  });

  it('persists locale to localStorage', () => {
    defineStrings({}, 'fr');
    setLocale('fr');
    expect(localStorage.getItem('locale')).toBe('fr');
    expect(getLocale()).toBe('fr');
  });

  it('falls back to en for unknown locale', () => {
    setLocale('xx');
    expect(getLocale()).toBe('en');
  });

  // Issue reported by a consuming app preparing for FR/CA: the old boot call
  // setLocale(getLocale()) stamped 'en' into localStorage on a fresh device, so
  // "never chose a language" became indistinguishable from "chose English" and
  // no later locale detection could tell them apart.
  it('does not persist the en default on a first boot', () => {
    setLocale(getLocale());
    expect(localStorage.getItem('locale')).toBe(null);
    expect(getLocale()).toBe('en');
  });

  it('does not persist en when asked for an unregistered locale', () => {
    setLocale('xx');
    expect(localStorage.getItem('locale')).toBe(null);
  });

  it('persists an explicit switch back to en once a locale is stored', () => {
    defineStrings({}, 'fr');
    setLocale('fr');
    setLocale('en');
    expect(localStorage.getItem('locale')).toBe('en');
    expect(getLocale()).toBe('en');
  });

  // A fresh module instance (query string defeats the ES module cache) stands in
  // for a page load: the stored locale must be active before any component
  // connects, with no setLocale() call in app/main.js.
  it('applies the stored locale at module load, without a boot call', async () => {
    localStorage.setItem('locale', 'fr');
    const fresh = await import('./strings.js?stored-locale');
    fresh.defineStrings({ 'foo.bar': 'Bonjour' }, 'fr');
    expect(fresh.getLocale()).toBe('fr');
    expect(fresh.t('foo.bar')).toBe('Bonjour');
    expect(document.documentElement.lang).toBe('fr');
  });
});

describe('document lang', () => {
  it('follows the active locale', () => {
    defineStrings({}, 'fr');
    setLocale('fr');
    expect(document.documentElement.lang).toBe('fr');
    defineStrings({}, 'ca');
    setLocale('ca');
    expect(document.documentElement.lang).toBe('ca');
  });

  it('reverts to en for an unregistered locale', () => {
    defineStrings({}, 'fr');
    setLocale('fr');
    setLocale('xx');
    expect(document.documentElement.lang).toBe('en');
  });
});

describe('reset', () => {
  it('clears all strings and resets locale to en', () => {
    defineStrings({ 'foo.bar': 'Hello' });
    defineStrings({ 'foo.bar': 'Bonjour' }, 'fr');
    setLocale('fr');
    reset();
    expect(t('foo.bar')).toBe('foo.bar');
    expect(getLocale()).toBe('en');
  });
});

describe('_snapshot / _restore (isolate: false regression)', () => {
  it('preserves a pre-existing consumer registration through a reset()/defineStrings()/reset() cycle', async () => {
    // Simulates a consuming app's app/strings.js: registers real strings as a module-load
    // side effect, which (per ES module caching) only ever runs once per worker — exactly
    // the scenario that leaked under vitest `isolate: false` before this fix.
    await import('./strings.fixture.js');
    expect(t('fixture.greeting')).toBe('Hello from fixture');

    const snapshot = _snapshot();

    // The mutate cycle strings.test.js's own beforeEach/afterEach run for every test.
    reset();
    defineStrings({ 'foo.bar': 'Hello' });
    reset();

    _restore(snapshot);

    expect(t('fixture.greeting')).toBe('Hello from fixture');
  });
});
