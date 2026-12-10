import { AppElement } from '../../core/app-element.js';
import { attachPointerGesture } from '../../core/pointer-gesture.js';

const OPEN_RATIO = 0.5; // reveal/commit threshold — past half its own width
// Mirrors --swipe-row-action-width's own default below; used only before the
// slotted action has ever laid out, so getBoundingClientRect() still reads 0.
const FALLBACK_REVEAL_WIDTH = 64;

// Swipe-to-reveal list row, with two ways to complete the revealed action —
// set via the `commit` attribute:
//   - 'tap' (default): swipe only ever opens or closes the reveal, never
//     commits by itself. The host supplies the action control (`slot="action"`,
//     typically an icon button) and wires its own click handler — this is the
//     one to use for delete, or anything else irreversible.
//   - 'release': crossing the threshold and releasing commits immediately
//     (fires `row-commit`, plays the same collapse as `collapse()`), same as
//     ui.md's "swipe to delete" release-to-trigger description — appropriate
//     for lighter, less consequential actions (archive, mark done, ...).
// Neither mode imports modules/toast/ — no module imports another module
// (library_tests/touch-action.test.js) — so pairing `row-commit` or a tap on
// the action slot with toast()/withUndo() happens in host code, not in here.
//
// Two input modes, set via the `driven` attribute:
//   - default: the row owns its own pointer handling. Zero wiring, for a host
//     with no other gestures on the same element.
//   - `driven`: the row installs NO pointer, click or keydown listener and no
//     scroll claim; the host's existing gesture disambiguator drives it by
//     calling swipeMove(dx) / swipeEnd(dx) / close(). This is how the row
//     composes with modules/gestures/ without importing it — the same
//     consumer-initiated shape modules/reorder/ uses for its drag, and for the
//     same reason: a second handler on one element would fight the first for
//     the pointer sequence and the axis claim. Focus handling stays in both
//     modes; it is not pointer input and the keyboard reveal is pure a11y.
class SwipeRow extends AppElement {
  static get observedAttributes() {
    return ['selecting', 'selected'];
  }

  template() {
    return `
      <style>
        :host {
          display: block;
          --swipe-row-action-width: 64px;
        }

        .row {
          position: relative;
          border-radius: var(--radius-lg);
          overflow: hidden;
        }

        /* Not locked to --color-danger: the revealed control is whatever the
           host slots in, and it is not always a delete. */
        .reveal {
          position: absolute;
          inset-block: 0;
          inset-inline-end: 0;
          display: flex;
          align-items: stretch;
          background: var(--swipe-row-reveal-bg, var(--color-danger));
        }
        .reveal.armed { filter: brightness(0.9); }

        ::slotted([slot="action"]) {
          all: unset;
          display: flex;
          align-items: center;
          justify-content: center;
          inline-size: var(--swipe-row-action-width);
          color: var(--color-text-inverse);
          cursor: pointer;
        }

        .content {
          position: relative;
          display: flex;
          align-items: center;
          gap: var(--space-3);
          min-block-size: var(--touch-target);
          background: var(--color-surface);
          border-radius: var(--radius-lg);
          padding: var(--space-3) var(--space-4);
          box-shadow: var(--shadow-card);
          touch-action: pan-y pinch-zoom;
          transform: translateX(var(--swipe-x, 0px));
          transition: transform 0ms linear;
          user-select: none;
          -webkit-user-select: none;
        }
        .content:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
        .content.dragging  { transition: none; }
        .content.snap-back { transition: transform var(--duration-normal) var(--ease-spring); }
        .content.snap-open { transition: transform var(--duration-fast) var(--ease-out); }

        .row.collapsing {
          transition: max-height var(--duration-normal) var(--ease-in-out);
          max-height: 0;
        }
        .row.collapsing .content,
        .row.collapsing .reveal {
          transition: opacity var(--duration-fast) var(--ease-in-out);
          opacity: 0;
        }

        @media (prefers-reduced-motion: reduce) {
          .content,
          .content.snap-back,
          .content.snap-open,
          .row.collapsing,
          .row.collapsing .content,
          .row.collapsing .reveal {
            transition: none !important;
          }
        }

        .check {
          display: none;
          flex-shrink: 0;
          inline-size: 22px;
          block-size: 22px;
          accent-color: var(--color-accent);
        }
        :host([selecting]) .check { display: block; }
        :host([selecting]) .content { cursor: pointer; }
        /* Opaque on purpose. .content sits directly over .reveal, which is a
           solid colour, so a translucent tint here lets that colour show
           through and a selected row reads muddy red instead of accent.
           --color-accent-light is the opaque tinted-surface token;
           --color-accent-subtle is rgba and would bleed. */
        :host([selected]) .content {
          background: var(--color-accent-light);
          box-shadow: inset 0 0 0 1.5px var(--color-accent);
        }

        .main { flex: 1; min-inline-size: 0; }
      </style>
      <div class="row" part="row">
        <div class="reveal" part="reveal"><slot name="action"></slot></div>
        <div class="content" part="content">
          <input class="check" type="checkbox" tabindex="-1" aria-hidden="true">
          <div class="main"><slot></slot></div>
        </div>
      </div>
    `;
  }

  subscribe() {
    this._row = this.shadowRoot.querySelector('.row');
    this._content = this.shadowRoot.querySelector('.content');
    this._reveal = this.shadowRoot.querySelector('.reveal');
    this._check = this.shadowRoot.querySelector('.check');
    this._isOpen = false;
    this._check.checked = this.selected;

    // Focus handling is not pointer input — it stays wired in driven mode too.
    this.listen(this, 'focusin', this._onFocusIn);
    this.listen(this, 'focusout', this._onFocusOut);

    if (!this.driven) {
      this.listen(this._content, 'click', this._onClick);
      this.listen(this._content, 'keydown', this._onKeyDown);
      this.listen(this, 'click', this._onActionSlotClick);
      this._detachGesture = this._attachOwnGesture();
      this._syncContentTabIndex();
    }
  }

  unsubscribe() {
    this._detachGesture?.();
    this._detachGesture = null;
  }

  attributeChangedCallback(name) {
    if (!this._content) return; // attribute set before first connect
    if (name === 'selecting') {
      this._closeReveal({ animate: false });
      if (!this.driven) this._syncContentTabIndex();
    }
    if (name === 'selected') this._check.checked = this.selected;
  }

  // The row is only keyboard-operable (tab-stop + Enter/Space) while it acts
  // as a selection toggle. Outside selecting mode, tapping it merely closes
  // an already-open reveal — not important enough to add a permanent extra
  // stop to every row's tab order.
  _syncContentTabIndex() {
    if (this.selecting) this._content.setAttribute('tabindex', '0');
    else this._content.removeAttribute('tabindex');
  }

  get selecting() { return this.hasAttribute('selecting'); }
  set selecting(v) { this.toggleAttribute('selecting', !!v); }

  get selected() { return this.hasAttribute('selected'); }
  set selected(v) { this.toggleAttribute('selected', !!v); }

  // 'tap' (default) or 'release' — see the class comment above.
  get commit() { return this.getAttribute('commit') === 'release' ? 'release' : 'tap'; }
  set commit(v) { this.setAttribute('commit', v); }

  // Set before connect — read once in subscribe() to decide whether to wire
  // the row's own input handling at all.
  get driven() { return this.hasAttribute('driven'); }
  set driven(v) { this.toggleAttribute('driven', !!v); }

  get open() { return this._isOpen; }

  // ── Driving the reveal ──────────────────────────────────────────────────
  // The row's own pointer handlers call these too, so the reveal maths has one
  // implementation with two entry points rather than a parallel driven path.
  // `dx` is the horizontal distance from the gesture's start, exactly what
  // modules/gestures/ already reports as `e.dx`.

  swipeMove(dx) {
    const w = this._revealWidth();
    const x = Math.max(-w, Math.min(0, (this._isOpen ? -w : 0) + dx));
    this._content.classList.add('dragging');
    this._content.style.setProperty('--swipe-x', `${x}px`);
    // Visual cue that release will commit — only meaningful in that mode;
    // ui.md's "slight colour intensification" at the threshold.
    if (this.commit === 'release') this._reveal.classList.toggle('armed', -x >= w * OPEN_RATIO);
    return x;
  }

  swipeEnd(dx) {
    this._content.classList.remove('dragging');
    const w = this._revealWidth();
    const x = Math.max(-w, Math.min(0, (this._isOpen ? -w : 0) + dx));
    if (x > -w * OPEN_RATIO) { this._closeReveal(); return; }
    if (this.commit === 'release') this._commit();
    else this._openReveal();
  }

  swipeCancel() {
    this._content.classList.remove('dragging');
    if (this._isOpen) this._openReveal({ animate: false });
    else this._closeReveal({ animate: false });
  }

  close({ animate = true } = {}) { this._closeReveal({ animate }); }

  // Plays the deletion collapse and resolves once it finishes. The caller
  // removes the item from its own data afterwards — this component never
  // mutates app state or reaches into the toast module itself. Also used
  // internally by _commit() for commit="release".
  collapse() {
    return new Promise(resolve => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        resolve();
        return;
      }
      const done = () => { this._row.removeEventListener('transitionend', done); resolve(); };
      this._row.addEventListener('transitionend', done);
      this._row.classList.add('collapsing');
      setTimeout(done, 300); // fallback if transitionend never fires
    });
  }

  // commit="release" path: crossing the threshold and releasing completes the
  // action immediately — there is no resting-open state to tap afterwards.
  // Also reachable without a swipe at all via _onActionSlotClick (a real
  // <button> in the action slot gets Enter/Space for free, same as any
  // native button).
  _commit() {
    this.dispatchEvent(new CustomEvent('row-commit', { bubbles: true, composed: true }));
    this.collapse();
  }

  // Listens on the host, not .reveal, because the action slot's content is
  // light DOM: a click dispatched on it only needs to bubble to its own
  // ancestor (the host), not cross into the shadow tree the way a click
  // starting inside the shadow root would.
  _onActionSlotClick = (e) => {
    if (this.commit !== 'release') return;
    if (!e.target.closest?.('[slot="action"]')) return;
    this._commit();
  };

  _revealWidth() {
    return this._reveal.getBoundingClientRect().width || FALLBACK_REVEAL_WIDTH;
  }

  _openReveal({ animate = true } = {}) {
    this._content.classList.toggle('snap-open', animate);
    this._content.style.setProperty('--swipe-x', `-${this._revealWidth()}px`);
    this._reveal.classList.remove('armed');
    this._isOpen = true;
  }

  _closeReveal({ animate = true } = {}) {
    this._content.classList.toggle('snap-back', animate);
    this._content.style.setProperty('--swipe-x', '0px');
    this._reveal.classList.remove('armed');
    this._isOpen = false;
  }

  // Keyboard/no-pointer path: the slotted action button is ordinary light-DOM
  // content, so it is already tab-reachable even while visually off-screen.
  // Bringing the reveal into view on focus makes it reachable *and* visible —
  // a hard a11y Tier 1 requirement here, since swipe has no keyboard analogue.
  _onFocusIn = (e) => {
    if (this.selecting) return;
    const el = e.target.closest?.('[slot="action"]') ?? (e.target.getAttribute?.('slot') === 'action' ? e.target : null);
    if (!el) return;
    this._openedByFocus = true;
    this._openReveal({ animate: false });
  };

  _onFocusOut = () => {
    if (!this._openedByFocus) return;
    this._openedByFocus = false;
    this._closeReveal({ animate: false });
  };

  _onClick = () => {
    if (this._suppressClick) { this._suppressClick = false; return; }
    if (this.selecting) { this._toggleSelected(); return; }
    if (this._isOpen) this._closeReveal();
  };

  // Mirrors _onClick's selecting branch so Enter/Space on a keyboard-focused
  // row do the same thing a tap does — selection has no pointer-only path.
  _onKeyDown = (e) => {
    if (!this.selecting || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); // Space must not also scroll the page
    this._toggleSelected();
  };

  _toggleSelected() {
    this.selected = !this.selected;
    this.dispatchEvent(new CustomEvent('row-toggle', {
      bubbles: true, composed: true, detail: { selected: this.selected },
    }));
  }

  // The row's own input mode. The machine that decides tap vs. press vs. swipe
  // is core/pointer-gesture.js — the same one modules/gestures/ exposes to
  // components — so the row does not carry a private copy of it.
  _attachOwnGesture() {
    return attachPointerGesture(this._content, {
      onTap: () => {
        if (this.selecting) { this._toggleSelected(); return; }
        if (this._isOpen) this._closeReveal();
      },
      onLongPress: () => {
        if (this.selecting) return;
        // A press and a real drag both still end in one synthetic click, which
        // the row's own click listener (kept for keyboard and AT activation)
        // would otherwise read as a fresh tap. Swallow exactly one.
        this._suppressClick = true;
        this.dispatchEvent(new CustomEvent('row-longpress', { bubbles: true, composed: true }));
      },
      onSwipeMove: (e) => { if (!this.selecting) this.swipeMove(e.dx); },
      onSwipe: (e) => {
        if (this.selecting) return;
        this._suppressClick = true;
        this.swipeEnd(e.dx);
      },
      // Interrupted mid-drag: snap back to whichever position the row actually
      // rested at before the gesture, not wherever the dead drag left it.
      onSwipeCancel: () => this.swipeCancel(),
    }, { axis: 'x' });
  }
}

customElements.define('swipe-row', SwipeRow);
