import { AppElement } from '../../core/app-element.js';

// A single-choice control for 2–4 short, mutually exclusive options on one
// track. Deliberately NOT the multi-select toggle-button row it resembles:
// that one is `aria-pressed` buttons, each its own tab stop. This is a
// radiogroup — one tab stop, arrow keys cycle — and the two should not share
// an element.
//
// Segments are data (`options`), not slotted content, so the real
// <input type="radio"> elements can live in here. Native grouping works
// because every input shares one shadow root — the opposite of <radio-option>,
// where each option is its own element and `name` silently fails to group
// across shadow boundaries. Owning the inputs is what gets arrow-key
// navigation and focus handling for free.
//
// Above four options the labels stop fitting on a phone; use a dropdown or a
// list instead. See .claude/ui.md.
class SegmentedControl extends AppElement {
  static get observedAttributes() {
    return ['value', 'disabled'];
  }

  template() {
    return `
      <style>
        :host { display: block; }

        .track {
          display: flex;
          gap: var(--space-1);
          padding: var(--space-1);
          background: var(--color-surface-raised);
          /* Not --radius-full. A pill track beside the buttons and cards it
             shares a sheet with reads as a different design language, which is
             what the tightened radius scale exposed. The segment sits one step
             below so the inset stays visible. */
          border-radius: var(--radius-md);
        }

        .seg {
          position: relative;
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          min-block-size: var(--touch-target);
          padding-inline: var(--space-3);
          border-radius: var(--radius-sm);
          cursor: pointer;
          user-select: none;
          -webkit-user-select: none;
          font-family: var(--font-family);
          font-size: var(--font-size-caption);
          /* Full-strength text, not --color-text-secondary. That token's own
             definition says "large text (18px+) only, never body-sized
             labels" — at this size it measures 2.87:1, under the 4.5:1 floor.
             The unselected segments have to stay readable, so the hierarchy
             comes from weight and the raised fill instead of from dimming. */
          color: var(--color-text-primary);
          font-weight: var(--font-weight-medium);
          white-space: nowrap;
          /* Also what lets a segment shrink: a flex item's automatic minimum
             size is only 0 when overflow is not visible. Without it the track
             would be pushed wider than its container by a long label. */
          overflow: hidden;
          transition: background var(--duration-fast) var(--ease-out),
                      color var(--duration-fast) var(--ease-out);
        }

        /* The ellipsis has to live on the span, not on .seg: .seg is a flex
           container, and text-overflow applies to the box whose own inline
           content overflows — it is not inherited. min-inline-size overrides
           the flex item's auto minimum, without which the span refuses to
           shrink below its text and spills past the segment. Both were wrong
           in 1.8.0/1.8.1, and because the segment centres its content a long
           label was clipped at BOTH ends with nothing marking the truncation. */
        .seg > span {
          min-inline-size: 0;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        input {
          position: absolute;
          inset: 0;
          margin: 0;
          opacity: 0;
          cursor: inherit;
        }

        /* The selected segment lifts, its label takes the accent, and it gets
           an underbar. In light the lift is what you read; in dark the shadow
           is invisible against a near-black ground, so the accent carries it.
           --color-accent-text, not the accent itself: 4.5:1 for text where the
           accent is 2.72:1 on white. */
        .seg:has(input:checked) {
          background: var(--color-surface);
          box-shadow: var(--shadow-card);
          color: var(--color-accent-text);
          font-weight: var(--font-weight-bold);
        }

        /* Colour alone is not enough. An app sets its own accent, and across
           ten plausible brand colours the raw accent cleared 3:1 against this
           surface for only six of them — and someone who does not separate
           that hue from grey has nothing left. The bar is a shape, so it reads
           regardless of hue or vision. Absolutely positioned on purpose: it
           must not take part in the flex layout, or it would push the label
           off centre. */
        .seg::after {
          content: '';
          position: absolute;
          inset-block-end: 5px;
          inset-inline-start: 50%;
          translate: -50% 0;
          inline-size: 22px;
          block-size: 2px;
          border-radius: var(--radius-full);
          background: var(--color-accent-text);
          opacity: 0;
          transition: opacity var(--duration-fast) var(--ease-out);
        }
        .seg:has(input:checked)::after { opacity: 1; }

        .seg:has(input:focus-visible) {
          outline: 2px solid var(--color-accent-text);
          outline-offset: 2px;
        }

        :host([disabled]) .track { opacity: 0.5; }
        :host([disabled]) .seg { cursor: not-allowed; }

        @media (prefers-reduced-motion: reduce) {
          .seg, .seg::after { transition: none; }
        }
      </style>
      <div class="track" part="track"></div>
    `;
  }

  subscribe() {
    this._track = this.shadowRoot.querySelector('.track');
    this._renderSegments();
    this.listen(this._track, 'change', this._onChange);
  }

  attributeChangedCallback(name) {
    if (!this._track) return; // attribute set before first connect
    if (name === 'value') this._syncChecked();
    if (name === 'disabled') this._syncDisabled();
  }

  // [{ value, label }]. Replacing the array re-renders the row — the same
  // data-driven shape modal-dialog uses for its tab segments.
  get options() { return this._options ?? []; }
  set options(list) {
    this._options = Array.isArray(list) ? list : [];
    if (this._track) this._renderSegments();
  }

  get value() { return this.getAttribute('value'); }
  set value(v) {
    if (v === null || v === undefined) this.removeAttribute('value');
    else this.setAttribute('value', v);
  }

  get disabled() { return this.hasAttribute('disabled'); }
  set disabled(v) { this.toggleAttribute('disabled', !!v); }

  _renderSegments() {
    this._track.textContent = '';
    for (const opt of this.options) {
      const seg = document.createElement('label');
      seg.className = 'seg';
      seg.part = 'segment';

      const input = document.createElement('input');
      input.type = 'radio';
      // Scoped to this shadow root, so a constant name cannot collide with
      // another instance's group.
      input.name = 'segment';
      input.value = opt.value;
      input.checked = opt.value === this.value;
      input.disabled = this.disabled;

      const label = document.createElement('span');
      label.textContent = opt.label;

      seg.append(input, label);
      this._track.appendChild(seg);
    }
  }

  _syncChecked() {
    for (const input of this._track.querySelectorAll('input')) {
      input.checked = input.value === this.value;
    }
  }

  _syncDisabled() {
    const off = this.disabled;
    for (const input of this._track.querySelectorAll('input')) input.disabled = off;
  }

  _onChange = (e) => {
    const input = e.target;
    if (!input || input.type !== 'radio') return;
    this.value = input.value;
    this.dispatchEvent(new CustomEvent('change', {
      bubbles: true, composed: true, detail: { value: input.value },
    }));
  };
}

customElements.define('segmented-control', SegmentedControl);
