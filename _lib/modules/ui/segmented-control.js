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
          overflow: hidden;
          text-overflow: ellipsis;
          transition: background var(--duration-fast) var(--ease-out),
                      color var(--duration-fast) var(--ease-out);
        }

        input {
          position: absolute;
          inset: 0;
          margin: 0;
          opacity: 0;
          cursor: inherit;
        }

        /* The selected segment lifts, and its label takes the accent. In light
           the lift is what you read; in dark the shadow is invisible against a
           near-black ground, so the accent carries it alone — which is why the
           colour is --color-accent-text (4.5:1 for text) and not the accent
           itself (2.72:1 on white, and would fail). */
        .seg:has(input:checked) {
          background: var(--color-surface);
          box-shadow: var(--shadow-card);
          color: var(--color-accent-text);
          font-weight: var(--font-weight-bold);
        }

        .seg:has(input:focus-visible) {
          outline: 2px solid var(--color-accent-text);
          outline-offset: 2px;
        }

        :host([disabled]) .track { opacity: 0.5; }
        :host([disabled]) .seg { cursor: not-allowed; }

        @media (prefers-reduced-motion: reduce) {
          .seg { transition: none; }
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
