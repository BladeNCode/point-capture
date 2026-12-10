// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import '../../core/app-element.js';
import './toggle-switch.js';

function mount({ checked = false, disabled = false } = {}) {
  const el = document.createElement('toggle-switch');
  if (checked) el.setAttribute('checked', '');
  if (disabled) el.setAttribute('disabled', '');
  document.body.appendChild(el);
  return el;
}

describe('toggle-switch', () => {
  it('reflects the checked attribute onto the internal input', () => {
    const el = mount({ checked: true });
    expect(el.shadowRoot.querySelector('input').checked).toBe(true);
    expect(el.checked).toBe(true);
  });

  it('reflects the disabled attribute onto the internal input', () => {
    const el = mount({ disabled: true });
    expect(el.shadowRoot.querySelector('input').disabled).toBe(true);
  });

  it('clicking the native input updates the checked attribute and re-dispatches a composed change event', () => {
    const el = mount();
    const onChange = vi.fn();
    el.addEventListener('change', onChange);
    const input = el.shadowRoot.querySelector('input');
    input.checked = true;
    input.dispatchEvent(new Event('change', { bubbles: true })); // native event never crosses the shadow boundary itself
    expect(el.hasAttribute('checked')).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].composed).toBe(true);
  });

  it('setting the checked property updates the internal input', () => {
    const el = mount();
    el.checked = true;
    expect(el.shadowRoot.querySelector('input').checked).toBe(true);
  });

  it('hides the label span when no text is slotted', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('.label').hidden).toBe(true);
  });

  it('shows the label span when text is slotted', () => {
    const el = document.createElement('toggle-switch');
    el.textContent = 'Dark mode';
    document.body.appendChild(el);
    expect(el.shadowRoot.querySelector('.label').hidden).toBe(false);
  });

  it('setting checked/disabled before the element connects does not throw', () => {
    const el = document.createElement('toggle-switch');
    expect(() => { el.checked = true; el.disabled = true; }).not.toThrow();
    document.body.appendChild(el);
    expect(el.shadowRoot.querySelector('input').checked).toBe(true);
    expect(el.shadowRoot.querySelector('input').disabled).toBe(true);
  });
});
