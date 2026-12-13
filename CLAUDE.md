# Point Capture

Log fencing bout data — from video or in person.

Built on Socle (see `_lib/lib-version.json` for the version and installed
modules). Shares its domain code with the other bladencode fencing apps
through the `app/shared` submodule (`fencing-shared`).

---

## About this app

### Purpose

Point Capture records what happens in a fencing bout — touches, cards, the
clock, period changes — as an append-only event log that can be reviewed,
enriched or reconstructed afterwards.

**The data structure matters more than the app.** The aim is a detailed,
durable way to describe a fencing bout; the capture UI is how that gets
exercised and proven. Where the two conflict, favour the longevity and
completeness of the data object over convenience in the app — including
carrying concepts the UI cannot yet capture.

### Context of use

At the side of a piste, standing, one-handed, phone held low while watching
the fencers rather than the screen — often in a noisy hall. Phone only.
Firefox and Chrome on Android are the targets; iOS Safari is not supported.
Logging from video is planned but deliberately deferred; the simplest live
case came first.

### Users

- **Referee** — officiates a live bout, recording touches and cards as they
  happen. The only persona the current UI serves.
- **Analyst** — receives a referee's bout and enriches it, typically from
  video. May or may not be the same person. Not yet built.
- **Observer** — a fencer's friend following the bout and inputting, enriching
  later. Same data, different hands.

The three capture presets (`referee-basic`, `standard`, `full-analyst`) are a
**UI concern only** — they control which optional fields the Capture screen
offers, never what an event may contain. The data must stay compatible across
all personas and across the other fencing apps.

### Key flows

1. **Start a bout** — weapon and format (Pool 5 / DE 15 / custom), then
   straight into capture.
2. **Run the clock** — tap the band to start; a tap *anywhere* halts it,
   because the real-world error is forgetting to stop it.
3. **Score a touch** — hold a half, deliberately not a tap. DOUBLE for
   simultaneous épée touches.
4. **Card a fencer** — rack, swipe the full-screen picker, apply. A red also
   awards the opponent a point.
5. **Correct the record** — open the log deck, swipe a row to reveal its
   action, tap it to void the touch or withdraw the card; Undo is in the
   toast. The same pattern as deleting a bout. **Swipe only, by decision** —
   the live screen's attention belongs to the clock and the score.
6. **End the bout** — from the deck, with confirmation. The score is settled
   and the log stays defensible.
7. **Share or receive a bout** — after the fact, possibly to another fencing
   app. Not yet built.
8. **Review it** — visualisation that makes a bout genuinely understandable is
   a key intended output. Not yet built.

### Known issues

- **A tie at full time opens the wrong sheet.** The toast asks for priority,
  then the bout-actions sheet opens — which holds only the clock-sound
  settings since the priority controls were removed. Resolved when priority
  is rebuilt; do not patch around it.

---

## Data model

Event types are append-only and replayed in full on boot.
`app/shared/vocabulary/events.js` is the authoritative list; **changes are
additive only** — renaming a type orphans every past event, and repurposing
one silently reinterprets history.

`bout:created` · `bout:completed` · `bout:deleted` · `bout:restored` ·
`touch:scored` · `touch:voided` · `touch:reinstated` · `card:issued` ·
`card:revoked` · `card:reinstated` ·
`timeout:called` · `priority:assigned` · `clock:updated`

Three layers in `app/shared`, each with a different job:

- **`vocabulary/`** — the protocol: event types (`events.js`) and `reason`
  codes for compensating events (`reasons.js`). Imports nothing.
- **`schema/bout.js`** — how events *fold* into one aggregate per bout:
  `{ bout, touches, officiating, clock }`.
- **`schema/commands.js`** — which events an *act* produces (score, double,
  card, withdraw, void, complete, clock). Pure; nothing is dispatched there.
  Any capture UI must go through these so the rules cannot drift.

Rules the data encodes:

- **Scores are always derived** — counted from the surviving valid touches on
  every touch, void and reinstatement. A `touch:scored` still carries
  `scoreAfter` (what the capturing device showed) as evidence in the stored
  event, but the fold never reads it, so a wrong or hostile claim cannot
  reach the board. A touch for neither side scores for nobody.
- **Nothing is deleted.** Voids and revocations are compensating events;
  `bout:deleted` is a soft flag and `bout:restored` reverses it. Undo is
  itself a compensating event (`touch:reinstated`, `card:reinstated`), so
  the log keeps that a correction was made and then reversed.
- **Simultaneous touches share a `pairId`** and are scored atomically, so
  neither reads as having arrived first.
- **A red card's point is a real `touch:scored`**, linked by
  `awardedByCardId` — not a special case in the fold.
- **Anything referenceable carries a caller-supplied id** (`schema/ids.js`),
  because the store's event id does not exist at dispatch time.
- **Reasons are codes, not prose.** Older events carry English sentences;
  treat an unrecognised reason as opaque text, never reject it.
- **An unknown event type is stored, re-shared and ignored** — never
  rejected. This is what lets the apps ship independently.
- **`valid: false` is the referee's own call** for off-target. It needs no
  separate concept.
- **No access control lives in the data.** Anyone holding a bout can modify
  it.
- **Device-local data never enters the event log.** Self-tags live in their
  own IndexedDB database (`app/store/local-tags.js`); clock-sound preferences
  in localStorage (`app/store/sound-prefs.js`). Neither can be exported.

### Planned additions

- **Actions belong in the data object**, to be added before the UI captures
  them: the action on a touch, and eventually actions that never land. Adding
  an event type later is easy; changing one is not.
- **Intentions are out of scope for now** — why an action was performed, or
  what the fencer was attempting. Valuable for training, not yet.
- **P-cards need handling, via a second dimension.** Passivity cards are
  separate from disciplinary cards under FIE rules: a fencer can hold both a
  yellow and a P-yellow, and they do not accumulate together. **Decided:**
  keep `cardType` and add `cardClass: 'disciplinary' | 'passivity'`, rather
  than inventing `p-yellow`-style types. `cardCounts` is derived, so
  reshaping it costs nothing stored.
- **Write down each event's fields, starting with `cardClass`.** Today only
  the type *names* are written down; the fields inside each event are
  implied by `commands.js` and the fold. Yet a field is already permanent
  once it is stored — renaming `pairId` would unpair every past double —
  so a written list makes visible a commitment that already exists rather
  than adding one. Keep it open, because the object is still evolving: a
  few lines per type in `vocabulary/events.js`, each field marked
  *stable* (in real logs; never rename or repurpose) or *provisional*
  (shape still moving), unknown fields always allowed, nothing rejected.
  Do it the next time an event gains a field, `cardClass` first. Start
  from doc 06's "As built" table (payloads as written, 2026-12-12), checked
  against `commands.js`.
  **Enforcement waits for Share**: an import check is built from this list
  when untrusted files first arrive, decided in that feature's `/scope`,
  and must stay as tolerant as the protocol (unknown types and reasons are
  kept).
- **Priority** is coming back as a control (`priority:assigned` already
  exists in the data).
- **One device per bout, in Pret Compet.** A referee picks a bout to judge,
  which blocks it for other devices until that device releases it (with an
  organiser override for a device that disappears — doc 03). The lock is
  coordination in Pret Compet's hub, **not data**: it never appears in a
  bout's events, consistent with "no access control lives in the data".
  So concurrent writers to one bout are not a design case; sequential ones
  (take-over, the Analyst, imports) are.
- **A score baseline event.** Because scores are always counted, a bout that
  genuinely starts mid-way — a referee taking over from a failed device
  without its log, an Observer joining late — needs an explicit "the board
  read 7–5 here" event to count from. Add it with the first flow that needs
  it; until then every bout starts at 0–0 with every touch recorded.
- Body location, piste location and context tags exist as preset field names
  but not as events. Whether they extend `touch:scored` or arrive as separate
  enrichment events is undecided, as is whether `officiating` should keep
  bundling cards with timeouts — an FIE rules review would inform that.

---

## Architecture

### Components — the app is being built from them

Everything is a Web Component extending `AppElement`. Three tiers:

- **Page** (`app/pages/`) — one per route. Reads the store, passes data into
  UI components, dispatches what they emit, navigates. Wiring only; must
  contain a `<main>` landmark.
- **UI** — properties in, events out (`{ bubbles: true, composed: true }`),
  **zero store knowledge**, testable with no store at all. Shared ones live
  in `app/shared/capture/`; app-only ones in `app/components/<name>/`.
- **Service** — invisible lifecycle elements (`<sw-manager>`).

The capture screen is **`<bout-capture>`**, in `app/shared/capture/` because
all three fencing apps will host it. It is far from finished — much of the
capture functionality is still to come — and new capture features belong
there (or in a sub-component beside it), not in `capture-page`. Its public
interface is documented at the top of the file. `capture-page` only feeds it
one bout's slices and writes its `bout-events` through a single serial queue,
so each act's events stay contiguous and a failed write stops its own batch
without stopping later ones.

More of the UI will become components as it grows. When adding UI, prefer a
new UI component with a documented properties/events interface over growing
a page. Put it in `app/shared/` only if another fencing app will need it.

### Translation

**Everything user-visible goes through `t()`** — including aria-labels and
toast text. English ships today; **French and Catalan are next, and more
languages may follow.** Do not translate yet — keep everything translatable.

- `app/strings.js` registers the shared table (`app/shared/strings/en.js`)
  then the app's own. It must be the **first import** in `app/main.js`.
- Strings the shared components use live in the shared table; strings only
  app pages use live in `app/strings.js`.
- **One key per sentence**, never fragments glued together — word order is
  not universal.
- **Never case-transform a translated string** (`toLowerCase()`); use a
  separate key (`card.red.name` / `card.red.inline`).
- **Never render a stored enum raw** — `weapon.*`, `status.*`, `side.*` map
  data to display text.
- Call `t('literal.key')` directly, not through a wrapper: the string tests
  find keys by scanning for `t('...')`, and a wrapper hides them.
- Plurals: one/other is enough for en/fr/ca. A language that needs more
  forms needs `Intl.PluralRules` — see the note at the end of `app/strings.js`.
- Socle (1.8.3+) applies the stored locale and sets `<html lang>` when
  `strings.js` loads. **Never call `setLocale()` at boot** — only for an
  explicit user choice. At boot it would store 'en' on a device that never
  chose a language, which blocks detecting one later (`navigator.languages`
  detection, when added, checks `localStorage.getItem('locale')` directly).

### Accessibility — cheap wins only

This is a phone-only refereeing tool, used by sight. **Screen-reader support
is not required.** Apply `/a11y` Tier 1 where it is cheap — touch targets
(`--touch-target`, 40px; hit areas may be larger than the visible control),
keyboard reachability, reduced motion, contrast that reads across a hall,
colour never the only signal. Skip Tier 2 ARIA work and visible tooltips on
icon-only controls. Existing aria-labels stay, and stay translatable.

---

## Constraints

- **Operated by feel.** The halves fill the screen; there is no small target
  to locate. The referee's attention is on the fencers.
- **State readable across the piste.** A running clock floods every surface
  violet — green and red are the fencers, yellow/red/black are cards.
- **Capture colours are fixed.** They live in `app/shared/capture/palette.js`,
  are applied by the components themselves, and do not change with theme or
  host app. App theme colours (`index.html`) do not reach the capture field.
- **Layout never shifts.** Period-button slots stay reserved so the clock does
  not move as controls appear.
- **Dangerous actions out of thumb reach.** Ending a bout lives in the deck;
  the bottom-right corner belongs to scoring.
- **Pull-to-refresh is disabled** — a downward swipe closes the log deck.
  State does survive a reload, so this is a gesture conflict rather than a
  data risk. Live bouts will reopen the question.
- **Haptics are never information.** `navigator.vibrate` is a silent no-op on
  Firefox for Android, so every pulse is backed by a visible change and a
  sound.
- **No patches in `_lib/`** — fix it upstream in Socle instead.
- **No formatter.** ESLint runs on correctness rules only; the hand-aligned
  string tables and comment blocks are deliberate.

## Common mistakes

- **Assuming `occurredAt` ordering is reliable.** Two sequential dispatches
  can share a millisecond. The store's replay order is safe (Socle 1.8.3
  makes `recordedAt` strictly increasing per device), but `occurredAt` — the
  field to read for display — can still tie, and anything sorted by it (the
  bout log) must pair on ids, never on order. This caused a real bug where a
  red card and its point rendered as two rows. `recordedAt` is the ordering
  key, not an exact clock reading.
- **Dispatching from a UI component.** UI components emit; pages dispatch.
  Capture acts go through `schema/commands.js`.
- **Reading a column of scores as a tally.** A voided row's stored score is a
  frozen snapshot from when it was voided, which is why the log shows no
  score on voided rows.
- **Treating the shared reducer's flat `state.bouts` shape as universal.**
  That is this app's placement; a competition app holds bouts under pools and
  brackets, and should import `applyBoutEvent` and place the result itself.
- **Testing through a shadow root you can't see.** `capture-page` →
  `<bout-capture>` → `<bout-log>` / `<clock-sound-settings>` are nested
  shadow roots. Synthetic pointer events in tests need `composed: true`, as
  real ones are.
- **Reading `scoreAfter` off the event payload.** It is the capturing
  device's claim, kept as evidence; the score is the fold's count.
- **Forgetting the cost of counting.** Every touch recounts its bout and every
  boot replays the whole log. Cheap for one bout; the competition app will
  need to revisit this at scale.

---

## Project structure

```
_lib/                ← Socle. Never edit — `npx socle update` replaces it.
app/
  main.js            ← entry: strings first, then boot, router, routes
  strings.js         ← string registration (shared table, then app table)
  pages/             ← one Page component per route (wiring only)
  components/<name>/ ← app-only UI components, each with its .test.js
  store/             ← reducer composition, presets, device-local storage
  shared/            ← git submodule: fencing-shared (its own repo)
    vocabulary/      ← event types and reason codes (the protocol)
    schema/          ← fold, commands, ids (pure, no Socle)
    capture/         ← shared UI components, incl. <bout-capture>
    strings/en.js    ← English for everything in shared
tests/
  unit/              ← Vitest
  e2e/               ← Playwright
utils/build.js       ← written by `npx socle update`
index.html           ← app theme tokens (not capture colours)
planning/            ← local design notes, NOT in git
```

`planning/` is local only. Code comments that cite "doc 01", "doc 09" and so
on refer to it. It was brought up to date on 2026-12-12: each doc opens with
a dated status note, superseded passages are marked in place rather than
deleted, and doc 06's "As built" section and doc 09's §0 summarise what
exists. Where planning and the code disagree, the code wins, then this file.
**When a build decision overturns a planning doc, add a dated note there**
— otherwise it drifts again.

## The shared submodule

`app/shared` is `fencing-shared`, a separate git repo
(`app/shared/README.md`). Changes there are committed **in that repo first**,
then the submodule pointer is bumped here (`chore: bump the shared
submodule — …`). Its `boundaries.test.js` enforces that `vocabulary/` imports
nothing and `schema/` never imports Socle. Its `capture/` tests run inside
this app (they need Socle and a DOM), via the `app/shared/**/*.test.js`
glob in `vitest.config.js`.

---

## Stack

- Vanilla JS, CSS, HTML — no runtime dependencies
- Web Components (`AppElement` from `_lib/core/app-element.js`)
- IndexedDB via `_lib/core/idb/` — append-only event log
- History API router from `_lib/core/router/`
- Service worker with offline-first caching
- Target browsers: Firefox and Android Chrome. iOS Safari is not supported.

## Rules

- Style values come from `_lib/core/styles/tokens.css` or the app theme in
  `index.html`. The capture screen's fixed colours come from
  `app/shared/capture/palette.js`; translucent inks a component needs are
  named once as custom properties on its `:host`.
- State flows one way: page reads store → UI component → event → page
  dispatches → store.
- No full re-renders after mount — targeted DOM updates. Lists are keyed
  (`<bout-list>`); the bout log rebuilds its list only, by design.
- CSS logical properties throughout (`margin-inline-start`, not `margin-left`)
- Fixed-position elements use `calc(var(--space-N) + var(--safe-area-top/bottom))` on the inset edge
- All custom events use `{ bubbles: true, composed: true }`
- Every new feature passes `/test`, `/a11y` (cheap Tier 1 only — see above),
  `/review`, and `/docs` before `/commit`

## Store

```js
import { dispatch, setState, getState } from '../../_lib/core/store/store.js';

dispatch('bout:created', { boutId, weapon });   // persisted, reduced, notified
setState('updateAvailable', true);              // ephemeral, not persisted

// In a component: auto-unsubscribed on disconnect
this.watch('bouts', bouts => { ... });
this.listen(el, 'click', handler);
```

## Commands

```bash
npm run build        # build to dist/
npm run dev          # build + serve at http://localhost:3003
npm run dev:https    # build + serve over HTTPS on the LAN, port 3003 (needs certs: `npx socle cert`)
npm test             # eslint + Vitest + Playwright — the full gate
npm run test:unit    # Vitest only
npm run test:watch   # Vitest in watch mode
npm run test:e2e     # Playwright only
npm run lint         # ESLint only
```

## Testing

- Unit tests live in `tests/unit/`; UI components keep theirs beside them
  (`app/components/<name>/<name>.test.js`, `app/shared/capture/*.test.js`).
- Add `// @vitest-environment happy-dom` only when a test needs the DOM.
- `fake-indexeddb` is loaded globally — never mock IDB.
- `tests/setup-strings.js` registers every string for every test file.
- Gesture components need, at module scope:
  `HTMLElement.prototype.setPointerCapture = () => {};` (and `release…`).
- Store callbacks are async after `dispatch()` — wait on the postcondition
  with `vi.waitFor`, never on a fixed delay.

Service workers only register on HTTPS or `localhost`; use `dev:https` to
test offline behaviour on a device. Cert files are gitignored.

## Workflow

- Before a new feature: `/scope`
- New component: `/component <name> <tier>`
- After a feature: `/test` → `/a11y` → `/review` → `/docs feature` → `/commit`
- Before shipping: `/test-pwa` → `/status` → `/docs changelog` → `/commit`

---

## Socle is ours, and it is local

Socle is a first-party library, developed in a sibling checkout and
npm-linked globally, so `npx socle` runs that working copy. A library bug is
fixable at source rather than worked around here
(`npm ls -g --depth=0 | grep socle` shows where it is linked from).

**Check the library's current source and `git log` before writing any
proposal or bug report** — twice we nearly proposed fixes it had already
made. Some proposals are declined with better reasoning than ours; for
example, the declined `app/migrations.js` hook is why `app/store/local-tags.js`
uses its own database (the full argument is in that file).

Reported from here and fixed in Socle 1.8.3: the locale default being stored
as a user choice, `<html lang>` never being set, same-millisecond events
replaying in random order, and writes resolving before they were durable.

### `npx socle update`

Writes exactly `_lib/core/`, `_lib/modules/<installed>`,
`_lib/lib-version.json`, `_lib/.lib-manifest.json`, `utils/build.js` and the
`package.json` devDependencies. **Nothing under `app/` is touched** — which is
why the shared submodule lives at `app/shared`. `_lib/` is not byte-identical
to the tarball: the CLI patches `--color-accent` into `tokens.css` and hashes
after that.
