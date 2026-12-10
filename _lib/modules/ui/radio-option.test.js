// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import '../../core/app-element.js';
import './radio-option.js';

function mount({ checked = false, disabled = false, name, value } = {}) {
  const el = document.createElement('radio-option');
  if (checked) el.setAttribute('checked', '');
  if (disabled) el.setAttribute('disabled', '');
  if (name) el.setAttribute('name', name);
  if (value) el.setAttribute('value', value);
  document.body.appendChild(el);
  return el;
}

describe('radio-option', () => {
  it('reflects checked/disabled/name/value onto the internal input', () => {
    const el = mount({ checked: true, disabled: true, name: 'preset', value: 'standard' });
    const input = el.shadowRoot.querySelector('input');
    expect(input.checked).toBe(true);
    expect(input.disabled).toBe(true);
    expect(input.name).toBe('preset');
    expect(input.value).toBe('standard');
  });

  it('clicking the native input re-dispatches a composed change event with the value', () => {
    const el = mount({ value: 'standard' });
    const onChange = vi.fn();
    el.addEventListener('change', onChange);
    const input = el.shadowRoot.querySelector('input');
    input.checked = true;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(el.hasAttribute('checked')).toBe(true);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      composed: true,
      detail: { value: 'standard', checked: true },
    }));
  });

  // Documents the limitation flagged in the component's header comment:
  // shared `name` across separate <radio-option> elements does NOT give
  // native cross-shadow-root exclusivity. A host that relied on `name`
  // alone to get one-at-a-time behaviour would have a real bug here.
  it('checking one radio-option does not un-check a sibling sharing the same name', () => {
    const a = mount({ name: 'group', value: 'a', checked: true });
    const b = mount({ name: 'group', value: 'b' });
    b.shadowRoot.querySelector('input').checked = true;
    b.shadowRoot.querySelector('input').dispatchEvent(new Event('change', { bubbles: true }));
    expect(a.checked).toBe(true); // still true — the host must manage exclusivity itself
    expect(b.checked).toBe(true);
  });

  it('hides the label span when no text is slotted', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('.label').hidden).toBe(true);
  });

  it('shows the label span when text is slotted', () => {
    const el = document.createElement('radio-option');
    el.textContent = 'Standard';
    document.body.appendChild(el);
    expect(el.shadowRoot.querySelector('.label').hidden).toBe(false);
  });

  it('setting checked/disabled/name/value before the element connects does not throw', () => {
    const el = document.createElement('radio-option');
    expect(() => {
      el.checked = true; el.disabled = true; el.name = 'preset'; el.value = 'standard';
    }).not.toThrow();
    document.body.appendChild(el);
    const input = el.shadowRoot.querySelector('input');
    expect(input.checked).toBe(true);
    expect(input.name).toBe('preset');
    expect(input.value).toBe('standard');
  });
});
