import { AppElement } from '../../core/app-element.js';

// Presentational wrapper around a real <input type="radio">. See
// toggle-switch.js for why 'change' is re-dispatched rather than relying on
// the native event — it doesn't cross the shadow boundary.
//
// Deliberately NOT relying on native `name`-based grouping for exclusivity.
// Verified (happy-dom, matches the known cross-browser inconsistency this
// was flagged for): checking one <radio-option>'s internal input does not
// uncheck another <radio-option>'s input even when both share the same
// `name` — each lives in its own shadow root, and the browser's native
// radio-group bookkeeping does not reach across that boundary. `name` is
// still forwarded to the internal input (harmless, and keeps the input
// correctly typed for any AT that inspects it directly), but the host is
// responsible for exclusivity: listen for `change` on every option in the
// group and set `.checked` on each one yourself. See docs/radio-option.md.
class RadioOption extends AppElement {
  static get observedAttributes() {
    return ['checked', 'disabled', 'name', 'value'];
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

        .dot {
          position: relative;
          flex-shrink: 0;
          inline-size: 22px;
          block-size: 22px;
          border: 1.5px solid var(--color-border);
          border-radius: var(--radius-full);
          background: var(--color-surface);
          transition: border-color var(--duration-fast) var(--ease-out);
        }
        .dot::after {
          content: '';
          position: absolute;
          inset: 5px;
          border-radius: var(--radius-full);
          background: var(--color-accent);
          transform: scale(0);
          transition: transform var(--duration-fast) var(--ease-out);
        }
        input:checked ~ .dot { border-color: var(--color-accent); }
        input:checked ~ .dot::after { transform: scale(1); }
        input:focus-visible ~ .dot { outline: 2px solid var(--color-accent); outline-offset: 2px; }

        @media (prefers-reduced-motion: reduce) {
          .dot, .dot::after { transition: none; }
        }
      </style>
      <label>
        <input type="radio">
        <span class="dot"></span>
        <span class="label"><slot></slot></span>
      </label>
    `;
  }

  subscribe() {
    this._input = this.shadowRoot.querySelector('input');
    this._syncInput();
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

  attributeChangedCallback() {
    if (!this._input) return; // attribute set before first connect
    this._syncInput();
  }

  _syncInput() {
    this._input.checked = this.hasAttribute('checked');
    this._input.disabled = this.hasAttribute('disabled');
    if (this.hasAttribute('name')) this._input.name = this.getAttribute('name');
    if (this.hasAttribute('value')) this._input.value = this.getAttribute('value');
  }

  get checked() { return this._input ? this._input.checked : this.hasAttribute('checked'); }
  set checked(v) { this.toggleAttribute('checked', !!v); }

  get disabled() { return this.hasAttribute('disabled'); }
  set disabled(v) { this.toggleAttribute('disabled', !!v); }

  get value() { return this.getAttribute('value'); }
  set value(v) { this.setAttribute('value', v); }

  get name() { return this.getAttribute('name'); }
  set name(v) { this.setAttribute('name', v); }

  _onChange = () => {
    this.toggleAttribute('checked', this._input.checked);
    this.dispatchEvent(new CustomEvent('change', {
      bubbles: true, composed: true, detail: { value: this.value, checked: this._input.checked },
    }));
  };
}

customElements.define('radio-option', RadioOption);
