import { AppElement } from '../../core/app-element.js';

// Presentational wrapper around a real <input type="checkbox"> — native
// keyboard, focus, and Space-to-toggle semantics come free; nothing here
// fakes them with a styled <div> and ARIA. "Switch" framing (vs. check-box's
// "will apply on submit" framing) because toggling it takes effect
// immediately — there is no separate save step for the caller to wait on.
//
// Native 'change'/'input' events are not composed — they do not cross the
// shadow boundary, so a listener on <toggle-switch> itself would never see
// them (verified: happy-dom and the DOM spec agree). This re-dispatches a
// plain 'change' event with { bubbles: true, composed: true } so it behaves
// like listening to a native input from the outside.
class ToggleSwitch extends AppElement {
  static get observedAttributes() {
    return ['checked', 'disabled'];
  }

  template() {
    return `
      <style>
        :host { display: inline-flex; }

        label {
          position: relative;
          display: inline-flex;
          align-items: center;
          gap: var(--space-3);
          min-block-size: var(--touch-target);
          min-inline-size: var(--touch-target);
          cursor: pointer;
        }
        :host([disabled]) label { cursor: not-allowed; opacity: 0.5; }

        input {
          position: absolute;
          inset-block: 0;
          inset-inline-start: 0;
          inline-size: var(--touch-target);
          block-size: 100%;
          margin: 0;
          opacity: 0;
          cursor: pointer;
        }
        :host([disabled]) input { cursor: not-allowed; }

        .track {
          position: relative;
          flex-shrink: 0;
          inline-size: 44px;
          block-size: 26px;
          border-radius: var(--radius-full);
          background: var(--color-border);
          transition: background var(--duration-fast) var(--ease-out);
        }
        .thumb {
          position: absolute;
          inset-block-start: 3px;
          inset-inline-start: 3px;
          inline-size: 20px;
          block-size: 20px;
          border-radius: var(--radius-full);
          background: var(--color-surface);
          box-shadow: var(--shadow-card);
          transition: transform var(--duration-fast) var(--ease-out);
        }
        input:checked ~ .track { background: var(--color-accent); }
        input:checked ~ .track .thumb { transform: translateX(18px); }
        input:focus-visible ~ .track { outline: 2px solid var(--color-accent); outline-offset: 2px; }

        @media (prefers-reduced-motion: reduce) {
          .track, .thumb { transition: none; }
        }
      </style>
      <label>
        <input type="checkbox">
        <span class="track"><span class="thumb"></span></span>
        <span class="label"><slot></slot></span>
      </label>
    `;
  }

  subscribe() {
    this._input = this.shadowRoot.querySelector('input');
    this._input.checked = this.hasAttribute('checked');
    this._input.disabled = this.hasAttribute('disabled');
    this.listen(this._input, 'change', this._onChange);
    // :empty can't see slotted content (the <slot> itself is always a child),
    // so collapsing the gap when no label text is given needs the real
    // [hidden] attribute instead — docs/components.md's documented pattern.
    const labelEl = this.shadowRoot.querySelector('.label');
    const slotEl = labelEl.querySelector('slot');
    const sync = () => { labelEl.hidden = slotEl.assignedNodes({ flatten: true }).length === 0; };
    this.listen(slotEl, 'slotchange', sync);
    sync();
  }

  attributeChangedCallback(name) {
    if (!this._input) return; // attribute set before first connect
    if (name === 'checked') this._input.checked = this.hasAttribute('checked');
    if (name === 'disabled') this._input.disabled = this.hasAttribute('disabled');
  }

  get checked() { return this._input ? this._input.checked : this.hasAttribute('checked'); }
  set checked(v) { this.toggleAttribute('checked', !!v); }

  get disabled() { return this.hasAttribute('disabled'); }
  set disabled(v) { this.toggleAttribute('disabled', !!v); }

  _onChange = () => {
    this.toggleAttribute('checked', this._input.checked);
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  };
}

customElements.define('toggle-switch', ToggleSwitch);
