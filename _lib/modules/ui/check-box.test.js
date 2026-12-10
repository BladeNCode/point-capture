// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import '../../core/app-element.js';
import './check-box.js';

function mount({ checked = false, disabled = false } = {}) {
  const el = document.createElement('check-box');
  if (checked) el.setAttribute('checked', '');
  if (disabled) el.setAttribute('disabled', '');
  document.body.appendChild(el);
  return el;
}

describe('check-box', () => {
  it('reflects the checked attribute onto the internal input', () => {
    const el = mount({ checked: true });
    expect(el.shadowRoot.querySelector('input').checked).toBe(true);
  });

  it('reflects the disabled attribute onto the internal input', () => {
    const el = mount({ disabled: true });
    expect(el.shadowRoot.querySelector('input').disabled).toBe(true);
  });

  it('clicking the native input re-dispatches a composed change event', () => {
    const el = mount();
    const onChange = vi.fn();
    el.addEventListener('change', onChange);
    const input = el.shadowRoot.querySelector('input');
    input.checked = true;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(el.hasAttribute('checked')).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].composed).toBe(true);
  });

  it('supports indeterminate as a property, not an attribute — matching the native input exactly', () => {
    const el = mount();
    el.indeterminate = true;
    expect(el.shadowRoot.querySelector('input').indeterminate).toBe(true);
    expect(el.hasAttribute('indeterminate')).toBe(false);
  });

  it('the checkmark rule excludes :indeterminate, so the dash wins when both are true', () => {
    // happy-dom's getComputedStyle does not apply shadow-root rules (see
    // CLAUDE.md testing notes) — asserted against the authored CSS itself,
    // same pattern modal-dialog.test.js uses for shadow-scoped rules.
    const css = new (customElements.get('check-box'))().template();
    expect(css).toContain('input:checked:not(:indeterminate) ~ .box svg.check');
  });

  it('hides the label span when no text is slotted', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('.label').hidden).toBe(true);
  });

  it('shows the label span when text is slotted', () => {
    const el = document.createElement('check-box');
    el.textContent = 'Auto-save on exit';
    document.body.appendChild(el);
    expect(el.shadowRoot.querySelector('.label').hidden).toBe(false);
  });

  it('setting indeterminate before the element connects does not throw', () => {
    const el = document.createElement('check-box');
    expect(() => { el.indeterminate = true; }).not.toThrow();
    document.body.appendChild(el);
    expect(el.shadowRoot.querySelector('input').indeterminate).toBe(true);
  });

  it('setting checked/disabled before the element connects does not throw', () => {
    const el = document.createElement('check-box');
    expect(() => { el.checked = true; el.disabled = true; }).not.toThrow();
    document.body.appendChild(el);
    expect(el.shadowRoot.querySelector('input').checked).toBe(true);
    expect(el.shadowRoot.querySelector('input').disabled).toBe(true);
  });
});
