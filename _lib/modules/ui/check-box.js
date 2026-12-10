import { AppElement } from '../../core/app-element.js';

// Presentational wrapper around a real <input type="checkbox">. See
// toggle-switch.js for why 'change' is re-dispatched rather than relying on
// the native event — it doesn't cross the shadow boundary.
class CheckBox extends AppElement {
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

        .box {
          position: relative;
          flex-shrink: 0;
          inline-size: 22px;
          block-size: 22px;
          border: 1.5px solid var(--color-border);
          border-radius: var(--radius-sm);
          background: var(--color-surface);
          display: flex;
          align-items: center;
          justify-content: center;
          transition: background var(--duration-fast) var(--ease-out),
                      border-color var(--duration-fast) var(--ease-out);
        }
        .box svg {
          inline-size: 13px;
          block-size: 13px;
          stroke: var(--color-text-inverse);
          opacity: 0;
          transition: opacity var(--duration-fast) var(--ease-out);
        }
        input:checked ~ .box,
        input:indeterminate ~ .box {
          background: var(--color-accent);
          border-color: var(--color-accent);
        }
        input:checked:not(:indeterminate) ~ .box svg.check { opacity: 1; }
        input:indeterminate ~ .box svg.dash { opacity: 1; }
        input:focus-visible ~ .box { outline: 2px solid var(--color-accent); outline-offset: 2px; }

        @media (prefers-reduced-motion: reduce) {
          .box, .box svg { transition: none; }
        }
      </style>
      <label>
        <input type="checkbox">
        <span class="box">
          <svg class="check" viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>
          <svg class="dash" viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round"><path d="M6 12h12"/></svg>
        </span>
        <span class="label"><slot></slot></span>
      </label>
    `;
  }

  subscribe() {
    this._input = this.shadowRoot.querySelector('input');
    this._input.checked = this.hasAttribute('checked');
    this._input.disabled = this.hasAttribute('disabled');
    this._input.indeterminate = this._pendingIndeterminate ?? false;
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

  // No reflected attribute, matching the native <input> API exactly — it
  // has no indeterminate *attribute* either, only the property.
  get indeterminate() { return this._input ? this._input.indeterminate : !!this._pendingIndeterminate; }
  set indeterminate(v) {
    this._pendingIndeterminate = !!v;
    if (this._input) this._input.indeterminate = !!v;
  }

  _onChange = () => {
    this.toggleAttribute('checked', this._input.checked);
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  };
}

customElements.define('check-box', CheckBox);
