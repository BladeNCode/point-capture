# Point Capture

Log fencing bout data — from video or in person

Scaffolded from Socle 0.16.1 on 2026-09-13.
Installed modules: core, gestures, sync, app-header, modal-dialog, toast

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
5. **Correct the record** — open the log deck, swipe a row left to void a
   touch or withdraw a card.
6. **End the bout** — from the deck, with confirmation. The score is settled
   and the log stays defensible.
7. **Share or receive a bout** — after the fact, possibly to another fencing
   app. Not yet built.
8. **Review it** — visualisation that makes a bout genuinely understandable is
   a key intended output. Not yet built.

### Data model

Ten event types, append-only, replayed in full on boot.
`app/shared/vocabulary/events.js` is the authoritative list; **changes are
additive only** — renaming a type orphans every past event, and repurposing
one silently reinterprets history.

`bout:created` · `touch:scored` · `touch:voided` · `card:issued` ·
`card:revoked` · `clock:updated` · `priority:assigned` · `timeout:called` ·
`bout:completed` · `bout:deleted`

The fold produces one aggregate per bout:
`{ bout, touches, officiating, clock }`.

Rules the data encodes:

- **Scores are derived**, never trusted incrementally — recomputed from
  surviving touches on every void.
- **Nothing is deleted.** Voids and revocations are compensating events;
  `bout:deleted` is a soft flag.
- **Simultaneous touches share a `pairId`** and are scored atomically, so
  neither reads as having arrived first.
- **A red card's point is a real `touch:scored`**, linked by
  `awardedByCardId` — not a special case in the reducer.
- **Anything referenceable carries a caller-supplied id**, because the store's
  event id does not exist at dispatch time.
- **An unknown event type is stored, re-shared and ignored** — never
  rejected. This is what lets the apps ship independently.
- **`valid: false` is the referee's own call** for off-target. It needs no
  separate concept.
- **No access control lives in the data.** Anyone holding a bout can modify
  it.

#### Planned additions

- **Actions belong in the data object**, to be added before the UI captures
  them: the action on a touch, and eventually actions that never land. Adding
  an event type later is easy; changing one is not.
- **Intentions are out of scope for now** — why an action was performed, or
  what the fencer was attempting. Valuable for training, not yet.
- **P-cards need handling, via a second dimension.** Passivity cards are
  separate from disciplinary cards under FIE rules: a fencer can hold both a
  yellow and a P-yellow, and they do not accumulate together. The current
  `cardType` is `yellow`/`red`/`black` only and cannot express this.
  **Decided:** keep `cardType` and add
  `cardClass: 'disciplinary' | 'passivity'`, rather than inventing
  `p-yellow`-style types. That models the actual rule instead of encoding it
  in string prefixes, and lets an analyst ask "how many reds?" per class.
  `cardCounts` is derived, so reshaping it costs nothing stored.
- Body location, piste location and context tags exist as preset field names
  but not as events. Whether they extend `touch:scored` or arrive as separate
  enrichment events is undecided, as is whether `officiating` should keep
  bundling cards with timeouts — an FIE rules review would inform that.

### Constraints

- **Operated by feel.** The halves fill the screen; there is no small target
  to locate. The referee's attention is on the fencers.
- **State readable across the piste.** A running clock floods every surface
  violet — green and red are the fencers, yellow/red/black are cards.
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
- **No patches in `_lib/`** — upstream to Socle instead.
- **No formatter.** ESLint runs on correctness rules only; the hand-aligned
  string tables and comment blocks are deliberate.

### Common mistakes

- **Assuming `Date.now()` ordering is reliable.** An awaited IDB round-trip
  can finish inside the same millisecond, so two sequential dispatches can
  share a timestamp. Pair on ids, never on order — this caused a real bug
  where a red card and its point rendered as two rows.
- **Reading a column of scores as a tally.** A voided row's score is a frozen
  snapshot from when it was voided. *Open question:* a better presentation
  might show both the original and the correction, since `touch:voided` is
  already its own event.
- **Treating the shared reducer's flat `state.bouts` shape as universal.**
  That is this app's placement; a competition app holds bouts under pools and
  brackets, and should import `applyBoutEvent` and place the result itself.
- **Case-transforming a translated string.** `name.toLowerCase()` is wrong in
  any language that capitalises nouns.
- **Forgetting scores are derived.** Full replay is cheap for one bout; the
  competition app will need to revisit this at scale.

---

## Stack

- Vanilla JS, CSS, HTML — no runtime dependencies
- Web Components (`AppElement` base class from `_lib/`)
- IndexedDB via `_lib/core/idb/` — append-only event log
- History API router from `_lib/core/router/`
- Service worker with offline-first caching
- Accent colour: `#E8824A` — change via `--color-accent` in `_lib/core/styles/tokens.css`
- Target browsers: Firefox and Android Chrome. iOS Safari is not supported — direct users to install Firefox.

---

## Project structure

```
_lib/            ← library code — never edit directly. Run `npx socle update` to upgrade.
app/
  components/    ← your Web Components
  pages/         ← your page components (one per route)
  store/         ← your store actions and reducer
  strings.js     ← English string defaults (must be first import in main.js)
  main.js        ← app entry point
tests/
  unit/          ← Vitest unit tests
  e2e/           ← Playwright E2E tests
utils/
  build.js       ← edit if custom build behaviour needed
index.html
manifest.json
dist/            ← generated by build, never commit
```

---

## Commands

```bash
npm run build        # build to dist/
npm run dev          # build + serve at http://localhost:3000
npm run dev:https    # build + serve at https://localhost:3000 (required for SW on mobile)
npm test             # Vitest unit tests (single run)
npm run test:watch   # Vitest in watch mode
npm run test:e2e     # Playwright E2E tests
```

---

## Rules

- All style values come from `_lib/core/styles/tokens.css` — no hardcoded colours, spacing, or sizes
- State flows one way: action → store → IDB → component
- No full re-renders after initial mount — targeted DOM updates only
- CSS logical properties throughout (`margin-inline-start`, not `margin-left`)
- Fixed-position elements use `calc(var(--space-N) + var(--safe-area-top/bottom))` on the inset edge
- All custom events must use `{ bubbles: true, composed: true }` — without `composed: true`, events fired inside a shadow root are swallowed and never reach parent listeners
- Every new feature passes `/test`, `/a11y`, `/review`, and `/docs` before `/commit`

---

## Components

Three tiers:

- **Page** — one per route, owns layout, subscribes to store slices. Must contain a `<main>` landmark element.
- **UI** — reusable widgets, receive data via properties, emit events upward, zero store knowledge. Must be testable in isolation with no store dependency.
- **Service** — invisible elements (`<sw-manager>`, `<db-init>`), manage lifecycle, never render.

All components extend `AppElement`. Override `template()` to return an HTML string (called once on connect). Use `subscribe()` / `unsubscribe()` for event listeners and store bindings.

```js
import { AppElement } from '../../_lib/core/app-element.js';

class MyWidget extends AppElement {
  template() {
    return `
      <style>:host { display: block; }</style>
      <p class="label"></p>
    `;
  }

  subscribe() {
    this._label = this.shadowRoot.querySelector('.label');
    // set up listeners and store subscriptions here
  }

  unsubscribe() {
    // clean up listeners here
  }
}

customElements.define('my-widget', MyWidget);
```

---

## Store

```js
import { dispatch, subscribe, unsubscribe, setState, getState } from '../../_lib/core/store/store.js';

// Write a domain event (persisted to IDB, runs reducer, notifies subscribers)
dispatch('GOAL_ADDED', { id, title });

// Ephemeral runtime state (not persisted, notifies subscribers)
setState('updateAvailable', true);

// Subscribe — called immediately with current value, then on every change
subscribe('goals', this._onGoals = goals => this._renderGoals(goals));

// Unsubscribe — always clean up in unsubscribe()
unsubscribe('goals', this._onGoals);
```

---

## Testing

Unit tests live in `tests/unit/`. Co-located `*.test.js` files exist in `_lib/` — read them as examples of correct test patterns.

**Environments:**
- Add `// @vitest-environment happy-dom` only when the test needs `document`, `customElements`, or Shadow DOM
- Pure store/IDB tests run in Node — no happy-dom annotation needed
- `fake-indexeddb` is loaded globally via `_lib/core/test-setup.js` — never mock IDB, run against the real API

**Gesture components** — happy-dom doesn't implement pointer capture. Add at module scope in any test file that mounts a gesture-enabled component:
```js
HTMLElement.prototype.setPointerCapture = () => {};
HTMLElement.prototype.releasePointerCapture = () => {};
```

**Async DOM assertions** — store callbacks fire asynchronously after `dispatch()`. Use `vi.waitFor` rather than asserting synchronously:
```js
await vi.waitFor(() => expect(el.shadowRoot.querySelector('.title').textContent).toBe('Hello'));
```

---

## Dev server and mobile testing

```bash
npm run dev          # desktop — http://localhost:3000
npm run dev:https    # mobile — https://localhost:3000 + https://<LAN-IP>:3000
```

Service workers only register on HTTPS or `localhost`. Always use `dev:https` when testing offline mode or SW behaviour on a real device.

`dev:https` is not included by default. Add it once per project (requires [mkcert](https://github.com/FiloSottile/mkcert)):

```bash
npx socle cert
```

This prompts for shared (`~/.socle-certs/`, reused across projects) or project-specific certs, runs `mkcert`, and adds the `dev:https` script to `package.json`. The Android CA install walkthrough runs automatically if you enter a LAN IP.

**Testing offline:**
1. Start `npm run dev:https`
2. Visit the HTTPS URL on the device — wait a few seconds for the SW to install and pre-cache all assets
3. Kill the server (`pkill -f "serve dist"`)
4. Reload on the device — the app should load fully from cache

Cert files (`*.pem`, `*.key`, `*.crt`) are gitignored — never commit them.

---

## Workflow

**Before starting a new feature:** run `/scope`

**Building a feature:**
- `/component <name> <tier>` — scaffold a new Web Component
- `/migration <version> <description>` — scaffold a schema migration

**After completing a feature:** `/test` → `/a11y` → `/review` → `/docs feature` → `/commit`

**Before shipping:** `/test-pwa` → `/status` → `/docs changelog` → `/commit`

**To upgrade `_lib/`:** `npx socle update`

---

## Socle is ours, and it is local

Socle is a first-party library, developed in a sibling checkout and
npm-linked globally, so `npx socle` runs that working copy rather than a
published package. A library bug is therefore fixable at source rather than
worked around here. `npm ls -g --depth=0 | grep socle` shows where it is
linked from.

**Check the library's current source before writing up any proposal or bug
report.** Not a style preference; it cost us twice. Once we drafted a proposal
offering a `toast.js` fix the library had already superseded with a better one,
and once we drafted a CLI finding that had been fixed in the release we were
about to install. Both were caught before sending, and both would have been
caught instantly by `git log` in that checkout.

Between 2026-10 and 2026-11 this produced Socle 1.4.0 through 1.7.0: the
`socle/` import specifier, `:where(:host)` on the base sheet, `Gestures.attach`
tap parity, a checksum-based `_lib/` modification guard, and the CLI no longer
offering devDependency downgrades. One proposal was declined with better
reasoning than ours — an `app/migrations.js` hook — because IndexedDB has one
version integer and two evolving sequences cannot share it; see
`app/store/local-tags.js` for the full argument and what we did instead.

---

## Updating _lib/

```bash
npx socle update
```

Writes exactly these paths and nothing else (confirmed against the CLI):
`_lib/core/`, `_lib/modules/<installed>`, `_lib/lib-version.json`,
`_lib/.lib-manifest.json`, `utils/build.js`, and `package.json`
devDependencies. **Nothing under `app/` is touched** — which is why our
shared submodule lives at `app/shared` and no longer at `_lib/fencing`.

Two things that are therefore *not* pristine in `_lib/` by design: the CLI
patches `--color-accent` into `core/styles/tokens.css`, and manifest hashes
are taken from disk after that rewrite. So `_lib/` holds no app code, but it
is not byte-identical to the library tarball — don't claim it is.

### `npx socle remove` / `npx socle manage` — was unguarded, fixed in 1.6.1

Before 1.6.1 these would delete a module our shared components import with no
warning at all, for two independent reasons: the scan matched only the literal
`_lib/modules/<name>/`, so our alias-form imports were invisible, and
`readdirSync(recursive: true)` does not descend symlinked directories, so
nothing under `app/shared` was scanned.

Both fixed upstream. The scan now also matches `socle/modules/<name>/` and
walks with `statSync`, which follows symlinks. Verified against this layout
rather than assumed: it finds `shared/capture/match-timer.js` and
`shared/capture/touch-target.js` as importers of **gestures**.

Only relevant now if you are on an older `_lib/` — then grep `app/shared`
yourself before removing anything.
