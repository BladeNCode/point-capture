# Changelog

All notable changes to this project are documented in this file.

Versions follow [Semantic Versioning](https://semver.org/).

---

## [0.5.1] — 2026-12-12

### Changed
- Updated Socle to 1.8.5, which carries four fixes reported from this app: the
  default language is no longer stored as if the user had chosen English (so a
  device can later follow its own language once French and Catalan ship),
  `<html lang>` now follows the active language, events recorded in the same
  millisecond replay in the order they happened, and a save only counts once
  it is actually on disk.
- Starting a new bout now waits for it to be saved before opening the capture
  screen.

### Removed
- The app's own boot-time locale call and `<html lang>` line, now that Socle
  handles both.

## [0.5.0] — 2026-12-12

### Added
- Correcting the log now works like deleting a bout: swipe a row to reveal its action, tap it to void the touch or withdraw the card, and Undo from the toast. Replaces the confirmation dialog. Withdrawing a red card also takes back its point, and Undo restores both.
- Two new shared events, `touch:reinstated` and `card:reinstated`, record an Undo as a compensating event — the log keeps that a correction was made and then reversed.
- A reload or crash no longer stops a running clock: if it was running and the page was gone for up to 30 seconds, it comes back running with the gap taken off. A stopped clock always comes back stopped.
- The "page not found" screen now links back to the bout list.

### Changed
- A red card's row in the log now reads like any other card ("Green — 🟥 red card").
- Scores are always counted from the surviving touches. A touch's own claimed score is kept in the log as evidence but never trusted, so an imported or hand-edited file cannot put a wrong score on the board.
- The capture screen is now a shared component (`<bout-capture>` in fencing-shared), ready for the other fencing apps; the rules for what each act writes (a red card's point, a double, a withdrawal) live in shared, tested commands.
- The capture screen's fixed colours now belong to the shared components rather than this app's theme. No visible change.
- Every user-visible string is translatable, ready for French and Catalan; the page's language attribute follows the active locale.
- Corrections and deletions are recorded with stable reason codes instead of English sentences.
- The back and actions buttons on the capture screen have a larger tap area, with no visible change.

### Fixed
- In a brand-new bout, the first tap on the clock flooded the fencer halves but did not start the clock.
- The clock showed the stored weapon value ("EPEE") instead of its name ("Épée").
- An Undo still showing after leaving the capture screen closed as if it had worked but changed nothing; it is now withdrawn with the screen.

## [0.4.0] — 2026-12-10

### Added
- Deleting a bout from the list is now swipe-or-tap-to-reveal, tap-to-delete, with an Undo toast — no confirmation dialog. Built on Socle 1.8.0's new `<swipe-row>`.
- A new `bout:restored` event (compensating event for `bout:deleted`) so the Undo above can actually reverse a soft delete, not just hide it.
- A new accent colour — electric teal-blue (`#22AFC9`), replacing the original steel-blue "Steel & White" theme. `--color-on-accent` and the new `--color-accent-text` token (Socle 1.8.0) are tuned alongside it.
- `--color-warning` shifted to a true orange (hue 26°) to stay distinct from the new accent and the existing amber/gold cluster (`--color-score-pending`, card-yellow).

### Changed
- The weapon picker on Home is now Socle 1.8.0's `<segmented-control>` instead of a hand-rolled pill-radio group.
- Updated Socle to 1.8.0: `modules/ui` (`swipe-row`, `segmented-control`, `toggle-switch`, `check-box`, `radio-option`), the tightened radius scale (`4/8/14/20`), and a fix for `_lib/core/test-setup.js` printing an `ExperimentalWarning` on every test run under Node 22+.

## [0.3.0] — 2026-12-06

### Added
- Scoring a touch now floods the field with the scorer's colour for an instant, and the scorer's name and score stay amber until the clock restarts — so a referee can tell at a glance, even mid-halt, whether a point has already been logged.
- A small dot beside the score gives that same "something's pending" signal a shape cue as well as a colour one — amber for an ordinary touch, red if the last point came from a card — so the signal doesn't rely on colour alone.
- A card that was just issued gets an amber ring around its mark in the rack, visible against a yellow, red, or black card alike.

### Changed
- Hold-to-score now tolerates ordinary hand tremor during the 500ms hold instead of silently cancelling on a few pixels of movement (brings in a fix to Socle's gesture library, upgraded to 1.7.4).
- The two fencers' resting field colours are now matched for perceived brightness — green no longer reads visibly lighter than red at rest.
- The score's digits now share the match clock's tightened letter-spacing, so the two read as the same typeface rather than looking like different fonts.

### Fixed
- The pending dot beside the score no longer shifts the name/score position when it appears or disappears.
- The amber ring marking a just-issued card is now visible against a yellow card — previously it was nearly indistinguishable from the card's own yellow fill.

## [0.2.0] — 2026-11-25

### Changed
- Shared fencing modules (`app/shared`) renamed away from internal "trifecta" naming ahead of public release.
- README rewritten with an accurate project overview and a working repo link.

### Added
- End-to-end test coverage for offline behaviour and data-persistence claims (a bout scored offline survives a reload, the event log replays correctly, cards and touches persist across sessions).

## [0.1.0] — 2026-11-25

### Added
- Initial referee bout-capture release: start a bout (weapon and format), run the clock, score touches (including épée doubles), issue and revoke cards, correct the record from the bout log, end the bout.
