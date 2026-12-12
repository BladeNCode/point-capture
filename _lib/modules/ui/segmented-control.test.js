// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import '../../core/app-element.js';
import './segmented-control.js';

const OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'light',  label: 'Light'  },
  { value: 'dark',   label: 'Dark'   },
];

function mount({ value = 'system', options = OPTIONS, disabled = false } = {}) {
  const el = document.createElement('segmented-control');
  if (value) el.setAttribute('value', value);
  if (disabled) el.setAttribute('disabled', '');
  document.body.appendChild(el);
  el.options = options;
  return el;
}

const inputs = el => [...el.shadowRoot.querySelectorAll('input')];
const checked = el => inputs(el).find(i => i.checked)?.value ?? null;

afterEach(() => { document.body.innerHTML = ''; });

describe('segmented-control — rendering', () => {
  it('renders one labelled radio per option', () => {
    const el = mount();
    expect(inputs(el).map(i => i.value)).toEqual(['system', 'light', 'dark']);
    expect([...el.shadowRoot.querySelectorAll('.seg span')].map(s => s.textContent))
      .toEqual(['System', 'Light', 'Dark']);
  });

  it('checks the segment matching value', () => {
    expect(checked(mount({ value: 'dark' }))).toBe('dark');
  });

  it('checks nothing when value matches no option', () => {
    expect(checked(mount({ value: 'sepia' }))).toBe(null);
  });

  it('re-renders when options are replaced', () => {
    const el = mount();
    el.options = [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }];
    expect(inputs(el).map(i => i.value)).toEqual(['on', 'off']);
  });

  it('tolerates a non-array assignment rather than throwing', () => {
    const el = mount();
    expect(() => { el.options = null; }).not.toThrow();
    expect(inputs(el)).toHaveLength(0);
  });
});

describe('segmented-control — selection', () => {
  it('reflects a value change onto the inputs', () => {
    const el = mount();
    el.value = 'light';
    expect(checked(el)).toBe('light');
  });

  it('dispatches a composed change event carrying the value', () => {
    const el = mount();
    const onChange = vi.fn();
    el.addEventListener('change', onChange);

    const target = inputs(el)[2];
    target.checked = true;
    target.dispatchEvent(new Event('change', { bubbles: true }));

    expect(el.value).toBe('dark');
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      composed: true, detail: { value: 'dark' },
    }));
  });

  it('every input shares one name, so the browser groups them natively', () => {
    // The opposite of <radio-option>: those live in separate shadow roots and
    // cannot be grouped by name. Here one shadow root means native grouping —
    // and therefore native arrow-key navigation — works.
    const names = new Set(inputs(mount()).map(i => i.name));
    expect(names.size).toBe(1);
  });

  it('two controls on one page do not share a group', () => {
    const a = mount({ value: 'system' });
    const b = mount({ value: 'dark' });
    expect(checked(a)).toBe('system');
    expect(checked(b)).toBe('dark'); // would have been cleared if grouped together
  });
});

describe('segmented-control — disabled', () => {
  it('disables every input when set at mount', () => {
    expect(inputs(mount({ disabled: true })).every(i => i.disabled)).toBe(true);
  });

  it('toggles the inputs when the attribute changes later', () => {
    const el = mount();
    el.disabled = true;
    expect(inputs(el).every(i => i.disabled)).toBe(true);
    el.disabled = false;
    expect(inputs(el).some(i => i.disabled)).toBe(false);
  });
});

describe('segmented-control — contrast-critical styling', () => {
  // Both of these were measured, and both are the reason this component looks
  // the way it does. happy-dom cannot compute shadow-root styles, so the
  // authored CSS is asserted as text.
  // Comments name the rejected tokens on purpose, so only real CSS is read.
  const css = () => new (customElements.get('segmented-control'))()
    .template().replace(/\/\*[\s\S]*?\*\//g, '');

  it('labels use full-strength text, never the large-text-only token', () => {
    const all = css();
    const seg = all.slice(all.indexOf('.seg {'));
    const body = seg.slice(0, seg.indexOf('}'));
    expect(body).toContain('var(--color-text-primary)');
    // 2.87:1 at this size — tokens.css says it is for 18px and up.
    expect(body).not.toContain('--color-text-secondary');
  });

  it('the selected label uses the text-grade accent, not the raw accent', () => {
    const all = css();
    const rule = all.slice(all.indexOf('.seg:has(input:checked)'));
    const body = rule.slice(0, rule.indexOf('}'));
    expect(body).toContain('var(--color-accent-text)');
    // --color-accent is 2.72:1 on white: fine for a mark, fails for text.
    expect(body).not.toMatch(/color:\s*var\(--color-accent\)/);
  });

  it('the selected segment is marked by a shape as well as a colour', () => {
    // An app picks its own accent, and across ten plausible brand colours the
    // raw accent cleared 3:1 against this surface for only six. Colour alone
    // also strands anyone who does not separate that hue from grey.
    const all = css();
    const rule = all.slice(all.indexOf('.seg::after'));
    const body = rule.slice(0, rule.indexOf('}'));
    expect(body).toContain('position: absolute');  // must not shift the label
    expect(body).toContain('var(--color-accent-text)');
    expect(all).toContain('.seg:has(input:checked)::after { opacity: 1; }');
  });

  it('a label too long for its segment truncates with an ellipsis', () => {
    // text-overflow is not inherited and applies to the box whose own inline
    // content overflows — .seg is a flex container, so putting it there did
    // nothing. The span also needs min-inline-size to shrink below its text.
    // Without both, a long label was clipped at BOTH ends (the segment centres
    // its content) with nothing marking the truncation.
    const all = css();
    const rule = all.slice(all.indexOf('.seg > span'));
    const body = rule.slice(0, rule.indexOf('}'));
    expect(body).toContain('text-overflow: ellipsis');
    expect(body).toContain('overflow: hidden');
    expect(body).toContain('min-inline-size: 0');
  });

  it('the segment clips, which is also what lets it shrink', () => {
    // A flex item's automatic minimum size is only 0 when overflow is not
    // visible. Remove this and one long label pushes the track past its
    // container instead of the segments sharing the width.
    const all = css();
    const seg = all.slice(all.indexOf('.seg {'));
    const body = seg.slice(0, seg.indexOf('}'));
    expect(body).toContain('overflow: hidden');
    expect(body).toContain('white-space: nowrap');
  });

  it('the track is not a pill', () => {
    const all = css();
    const rule = all.slice(all.indexOf('.track {'));
    const body = rule.slice(0, rule.indexOf('}'));
    expect(body).toContain('var(--radius-md)');
    expect(body).not.toContain('--radius-full');
  });
});
