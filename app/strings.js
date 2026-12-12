import { defineStrings } from '../_lib/core/strings.js';
import { en as sharedEn } from './shared/strings/en.js';

// MUST stay the first import in main.js. defineStrings() runs as a module-load
// side effect, and a component that renders before this file has loaded calls
// t() against an empty table — which does not throw, it silently renders the
// key. "card-picker.cancel" on a button is the symptom.

// The shared fencing components' own strings — the whole capture screen,
// weapon and side names included — registered by the app because
// fencing-shared/strings/en.js deliberately imports nothing, not even Socle.
// Registered first so an app-specific key below can deliberately override one.
defineStrings(sharedEn);

defineStrings({
  // The product name. A key rather than a literal so a locale can
  // transliterate it or keep it — that is the translator's call.
  'app.name': 'Point Capture',

  'not-found.title': 'Page not found',
  'not-found.home':  'Back to your bouts',

  // ── Socle's own components ───────────────────────────────────────────────
  'update-banner.available': 'Update available',
  'update-banner.reload':    'Reload',
  'update-banner.dismiss':   'Dismiss',
  'toast.close':             '×',
  // modal-dialog labels each tab segment of a multi-tab sheet.
  'modal-dialog.tab-label':  'Page {index} of {count}',

  // ── Enum display values ──────────────────────────────────────────────────
  // A stored value is data and must never reach the screen untranslated.
  // weapon.* and side.* live in the shared table, since the capture screen
  // needs them too; status is only shown on this app's bout list.
  'status.in-progress': 'in progress',
  'status.complete':    'complete',

  // ── Bout list ────────────────────────────────────────────────────────────
  'home.new-bout':   'New Bout',
  'home.empty':      'No bouts yet — tap New Bout to start.',
  'home.vs':         '{a} vs {b}',
  'home.untitled':   'Bout',
  'home.ended':      'ended {when}',
  'home.deleted':    'Bout deleted',
  'home.delete-bout': 'Delete bout',
  'home.undo':        'Undo',

  // ── New-bout dialog ──────────────────────────────────────────────────────
  'new-bout.title':        'New bout',
  'new-bout.weapon':       'Weapon',
  'new-bout.format':       'Format',
  'new-bout.target-score': 'Target score',
  'new-bout.period-length': 'Period length (s)',
  'new-bout.period-count': 'Number of periods',
  // Placeholders show an example value, so the number stays in the string —
  // a translator may well want a different separator or no "e.g." at all.
  'new-bout.eg-target':    'e.g. 15',
  'new-bout.eg-length':    'e.g. 180',
  'new-bout.eg-count':     'e.g. 3',
  'new-bout.cancel':       'Cancel',
  'new-bout.start':        'Start',

  // ── Format presets ───────────────────────────────────────────────────────
  'preset.pool':   'Pool (5 touches)',
  'preset.de':     'Direct Elimination (15 touches)',
  'preset.custom': 'Custom',

  // ── Capture presets ──────────────────────────────────────────────────────
  'capture-preset.referee-basic': 'Referee / Basic',
  'capture-preset.standard':      'Standard',
  'capture-preset.full-analyst':  'Full / Analyst',

  // ── Capture route ────────────────────────────────────────────────────────
  // The capture screen's own strings are in the shared table. This one is
  // the page's: it owns saving.
  'capture.toast.save-failed': 'Could not save that — try again',
});

// ─────────────────────────────────────────────────────────────────────────────
// A NOTE ON PLURALS, because the next person will hit it
//
// Socle's t() does {param} substitution and nothing else — no plural rules, no
// gender, no ordinals. Where English needs two forms we ship two keys and pick
// between them at the call site (see card-rack.red.one / .red.other).
//
// That is correct for the locales planned next. French and Catalan share
// English's one/other split for the counts that reach the plural form (a red
// count is only ever pluralised from 2 up, where French's "0 and 1 are one"
// rule never applies). It is NOT enough in general: Polish needs four forms,
// Arabic six, and more languages may follow. Do not extend the two-key pattern
// into a general plural rule — a half-rule reads as working while being wrong
// nearly everywhere. If such a locale arrives, reach for Intl.PluralRules at
// the call sites that need it, which is currently exactly one.
//
// A NOTE ON WHAT IS NOT TRANSLATED
//
// Screen-reader labels in the shared components ARE keyed, because they are
// the only strings that count things and leaving them hardcoded would hide the
// plural problem rather than solve it. But this app does not target screen
// readers — it is a purely visual interface and will not work for a blind
// fencer — so those labels are not a priority to translate well, only to keep
// translatable.
// ─────────────────────────────────────────────────────────────────────────────
