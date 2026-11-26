# Point Capture

Record a fencing bout as it happens — touches, cards and the clock — from the side of the piste.

**[Try it](https://bladencode.github.io/point-capture/)** · installs as a PWA and works offline.

## What it does

- Scores a bout one-handed, with your eyes on the fencers rather than the phone. You hold a half of the screen to score; a tap anywhere halts the clock.
- Runs the match clock with period handling, configurable length, and audible warnings as time runs out.
- Issues and withdraws cards. A red card awards the opponent a point automatically.
- Records simultaneous touches as a single double, so neither fencer reads as having scored first.
- Keeps an append-only log you can correct. Voiding a touch or withdrawing a card leaves the original visible and struck through, because a bout may have to be defended afterwards.
- Stores everything locally in IndexedDB as an event log, replayed on load. Nothing leaves the device.

## Running locally

The shared fencing modules are a git submodule, so clone with it:

```bash
git clone --recurse-submodules https://github.com/BladeNCode/point-capture.git
cd point-capture
npm install
npm run dev          # builds and serves at http://localhost:3003
```

If you already cloned without the submodule, `app/shared` will be empty and the
build cannot resolve any shared component:

```bash
git submodule update --init
```

To test on a phone, you need HTTPS — service workers only register on HTTPS or
localhost:

```bash
npx socle cert       # one-time, creates local certificates
npm run dev:https    # serves on your LAN at https://<your-ip>:3003
```

`adb reverse tcp:3003 tcp:3003` is worth knowing for Android: the phone then
reaches the server at `https://localhost:3003`, which is a secure context, so
installation and offline caching behave as they do in production.

## Running tests

```bash
npm test             # lint, unit tests, then end-to-end
npm run test:unit    # unit only
npm run test:e2e     # Playwright only
npm run lint         # ESLint only
```

The unit run includes the shared modules' own tests, via `app/shared/**/*.test.js`.
They execute against this app's copy of the library, which is deliberate — it
catches library drift at the consumer rather than in isolation.

## Deploying

Push to `main`. GitHub Actions runs lint, unit tests, the build and the
end-to-end suite, and deploys to GitHub Pages only if all of it passes.

The runner and Playwright are both pinned and must move together — see the
comment in `.github/workflows/ci.yml` before changing either.

## Built on

[Socle](https://github.com/elforn/Socle), a vanilla-JS PWA library, vendored
into `_lib/`. Never edit `_lib/` directly: `npx socle update` replaces it
wholesale. Shared fencing code lives in
[fencing-shared](https://github.com/BladeNCode/fencing-shared), submoduled at
`app/shared`, which updates never touch.

## Licence

[Mozilla Public License 2.0](LICENSE). Per-file copyleft: modifications to
these files stay open, while combining them with other code does not oblige you
to open that.
