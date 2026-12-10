// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import '../../core/app-element.js';
import './swipe-row.js';

// happy-dom does not implement pointer capture — no-op stubs (see CLAUDE.md testing notes).
HTMLElement.prototype.setPointerCapture = () => {};
HTMLElement.prototype.releasePointerCapture = () => {};

function mount({ selecting = false, selected = false, actionWidth = 64, commit, driven = false } = {}) {
  const el = document.createElement('swipe-row');
  if (selecting) el.setAttribute('selecting', '');
  if (selected) el.setAttribute('selected', '');
  if (commit) el.setAttribute('commit', commit);
  if (driven) el.setAttribute('driven', '');
  el.innerHTML = `
    <span>Row content</span>
    <button slot="action" aria-label="Delete">x</button>
  `;
  document.body.appendChild(el);
  el.shadowRoot.querySelector('.reveal').getBoundingClientRect = () => ({ width: actionWidth });
  return el;
}

function pointer(type, clientX, extra = {}) {
  return new PointerEvent(type, { button: 0, pointerId: 1, clientX, clientY: 0, bubbles: true, cancelable: true, ...extra });
}

function swipe(content, { from, to }) {
  content.dispatchEvent(pointer('pointerdown', from));
  content.dispatchEvent(pointer('pointermove', to));
  content.dispatchEvent(pointer('pointerup', to));
}

describe('swipe-row', () => {
  it('renders default and action slots', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('.reveal slot').name).toBe('action');
    expect(el.open).toBe(false);
  });

  it('a swipe past half the reveal width opens it', () => {
    const el = mount({ actionWidth: 80 });
    const content = el.shadowRoot.querySelector('.content');
    swipe(content, { from: 200, to: 200 - 45 }); // past 40px (half of 80)
    expect(el.open).toBe(true);
    expect(content.style.getPropertyValue('--swipe-x')).toBe('-80px');
  });

  it('a short swipe snaps back closed', () => {
    const el = mount({ actionWidth: 80 });
    const content = el.shadowRoot.querySelector('.content');
    swipe(content, { from: 200, to: 200 - 20 }); // under the 40px commit point
    expect(el.open).toBe(false);
    expect(content.style.getPropertyValue('--swipe-x')).toBe('0px');
  });

  it('tapping an open row closes it without firing row-toggle', () => {
    const el = mount({ actionWidth: 80 });
    const content = el.shadowRoot.querySelector('.content');
    swipe(content, { from: 200, to: 100 });
    expect(el.open).toBe(true);
    // The browser fires its own synthetic click right after a real drag's
    // pointerup; _suppressClick exists to consume exactly that one.
    content.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const onToggle = vi.fn();
    el.addEventListener('row-toggle', onToggle);
    // A genuine second tap: pointerdown/up with no intervening move, then its
    // own (unsuppressed) click.
    content.dispatchEvent(pointer('pointerdown', 50));
    content.dispatchEvent(pointer('pointerup', 50));
    content.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(el.open).toBe(false);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('a vertical drag is ignored and never opens the reveal', () => {
    const el = mount({ actionWidth: 80 });
    const content = el.shadowRoot.querySelector('.content');
    content.dispatchEvent(pointer('pointerdown', 200, { clientY: 0 }));
    content.dispatchEvent(pointer('pointermove', 205, { clientY: 60 }));
    content.dispatchEvent(pointer('pointerup', 205, { clientY: 60 }));
    expect(el.open).toBe(false);
  });

  it('a long press without movement dispatches row-longpress', async () => {
    vi.useFakeTimers();
    const el = mount();
    const content = el.shadowRoot.querySelector('.content');
    const onLongPress = vi.fn();
    el.addEventListener('row-longpress', onLongPress);
    content.dispatchEvent(pointer('pointerdown', 200));
    vi.advanceTimersByTime(500);
    expect(onLongPress).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('movement past the tap threshold cancels the pending long press', () => {
    vi.useFakeTimers();
    const el = mount({ actionWidth: 80 });
    const content = el.shadowRoot.querySelector('.content');
    const onLongPress = vi.fn();
    el.addEventListener('row-longpress', onLongPress);
    content.dispatchEvent(pointer('pointerdown', 200));
    content.dispatchEvent(pointer('pointermove', 180));
    vi.advanceTimersByTime(500);
    expect(onLongPress).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('selecting mode suspends swipe and toggles selected on click', () => {
    const el = mount({ selecting: true, actionWidth: 80 });
    const content = el.shadowRoot.querySelector('.content');
    swipe(content, { from: 200, to: 100 });
    expect(el.open).toBe(false); // swipe is a no-op while selecting

    const onToggle = vi.fn();
    el.addEventListener('row-toggle', onToggle);
    content.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(el.selected).toBe(true);
    expect(onToggle).toHaveBeenCalledWith(expect.objectContaining({ detail: { selected: true } }));
    expect(el.shadowRoot.querySelector('.check').checked).toBe(true);
  });

  it('turning selecting on closes any open reveal', () => {
    const el = mount({ actionWidth: 80 });
    const content = el.shadowRoot.querySelector('.content');
    swipe(content, { from: 200, to: 100 });
    expect(el.open).toBe(true);
    el.selecting = true;
    expect(el.open).toBe(false);
  });

  it('setting selected updates the checkbox without a prior render', () => {
    const el = mount({ selecting: true });
    el.selected = true;
    expect(el.shadowRoot.querySelector('.check').checked).toBe(true);
  });

  it('focusing the slotted action button reveals it without a swipe', () => {
    const el = mount({ actionWidth: 80 });
    const btn = el.querySelector('[slot="action"]');
    btn.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    expect(el.open).toBe(true);
    btn.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
    expect(el.open).toBe(false);
  });

  it('collapse() resolves after the transition and adds the collapsing class', async () => {
    const el = mount();
    const row = el.shadowRoot.querySelector('.row');
    const done = el.collapse();
    expect(row.classList.contains('collapsing')).toBe(true);
    row.dispatchEvent(new Event('transitionend'));
    await done;
  });

  it('collapse() resolves immediately under reduced motion', async () => {
    const original = window.matchMedia;
    window.matchMedia = vi.fn(q => ({ matches: q.includes('prefers-reduced-motion') }));
    const el = mount();
    await el.collapse();
    window.matchMedia = original;
  });

  it('a swipe past half the reveal width the other way closes an already-open row', () => {
    const el = mount({ actionWidth: 80 });
    const content = el.shadowRoot.querySelector('.content');
    swipe(content, { from: 200, to: 100 }); // open it first
    expect(el.open).toBe(true);
    content.dispatchEvent(new MouseEvent('click', { bubbles: true })); // consume the synthetic click
    swipe(content, { from: 100, to: 100 + 45 }); // drag back right past the 40px commit point
    expect(el.open).toBe(false);
    expect(content.style.getPropertyValue('--swipe-x')).toBe('0px');
  });

  it('pointercancel mid-drag resets state without leaving the row stuck', () => {
    const el = mount({ actionWidth: 80 });
    const content = el.shadowRoot.querySelector('.content');
    content.dispatchEvent(pointer('pointerdown', 200));
    content.dispatchEvent(pointer('pointermove', 100)); // crosses into 'swipe' phase
    content.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true }));
    // A fresh gesture afterwards behaves normally — nothing was left half-wired.
    swipe(content, { from: 200, to: 100 });
    expect(el.open).toBe(true);
  });

  it('focusing row content outside the action slot does not reveal it', () => {
    const el = mount({ actionWidth: 80 });
    const span = el.querySelector('span');
    span.tabIndex = 0;
    span.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    expect(el.open).toBe(false);
  });

  it('setting selecting/selected before the element connects does not throw', () => {
    const el = document.createElement('swipe-row');
    expect(() => { el.selecting = true; el.selected = true; }).not.toThrow();
    el.innerHTML = '<span>Row</span><button slot="action">x</button>';
    document.body.appendChild(el);
    expect(el.selecting).toBe(true);
    expect(el.shadowRoot.querySelector('.check').checked).toBe(true);
  });

  it('content is only a tab stop while selecting', () => {
    const el = mount();
    const content = el.shadowRoot.querySelector('.content');
    expect(content.hasAttribute('tabindex')).toBe(false);
    el.selecting = true;
    expect(content.getAttribute('tabindex')).toBe('0');
    el.selecting = false;
    expect(content.hasAttribute('tabindex')).toBe(false);
  });

  it('Enter toggles selection while selecting, like a tap would', () => {
    const el = mount({ selecting: true });
    const content = el.shadowRoot.querySelector('.content');
    const onToggle = vi.fn();
    el.addEventListener('row-toggle', onToggle);
    content.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(el.selected).toBe(true);
    expect(onToggle).toHaveBeenCalledWith(expect.objectContaining({ detail: { selected: true } }));
  });

  it('Space toggles selection and does not scroll the page', () => {
    const el = mount({ selecting: true });
    const content = el.shadowRoot.querySelector('.content');
    const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    content.dispatchEvent(event);
    expect(el.selected).toBe(true);
    expect(event.defaultPrevented).toBe(true);
  });

  it('Enter/Space do nothing while not selecting', () => {
    const el = mount();
    const content = el.shadowRoot.querySelector('.content');
    content.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(el.selected).toBe(false);
  });

  it('removes its drag listeners and pending timer on disconnect', () => {
    vi.useFakeTimers();
    const el = mount();
    const content = el.shadowRoot.querySelector('.content');
    const onLongPress = vi.fn();
    el.addEventListener('row-longpress', onLongPress);
    content.dispatchEvent(pointer('pointerdown', 200));
    el.remove();
    vi.advanceTimersByTime(500);
    expect(onLongPress).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  describe('commit="release"', () => {
    it('a swipe past the threshold commits immediately instead of resting open', () => {
      const el = mount({ actionWidth: 80, commit: 'release' });
      const content = el.shadowRoot.querySelector('.content');
      const row = el.shadowRoot.querySelector('.row');
      const onCommit = vi.fn();
      el.addEventListener('row-commit', onCommit);
      swipe(content, { from: 200, to: 200 - 45 }); // past the 40px commit point
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(row.classList.contains('collapsing')).toBe(true);
      expect(el.open).toBe(false); // there is no resting-open state in this mode
    });

    it('a short swipe still just snaps back, without committing', () => {
      const el = mount({ actionWidth: 80, commit: 'release' });
      const content = el.shadowRoot.querySelector('.content');
      const onCommit = vi.fn();
      el.addEventListener('row-commit', onCommit);
      swipe(content, { from: 200, to: 200 - 20 }); // under the commit point
      expect(onCommit).not.toHaveBeenCalled();
      expect(el.open).toBe(false);
    });

    it('clicking the action slot also commits, giving Enter/Space a native fallback', () => {
      const el = mount({ commit: 'release' });
      const btn = el.querySelector('[slot="action"]');
      const onCommit = vi.fn();
      el.addEventListener('row-commit', onCommit);
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
      expect(onCommit).toHaveBeenCalledTimes(1);
    });

    it('arms past the threshold while dragging, and un-arms on a short release', () => {
      const el = mount({ actionWidth: 80, commit: 'release' });
      const content = el.shadowRoot.querySelector('.content');
      const reveal = el.shadowRoot.querySelector('.reveal');
      content.dispatchEvent(pointer('pointerdown', 200));
      content.dispatchEvent(pointer('pointermove', 200 - 20)); // under threshold
      expect(reveal.classList.contains('armed')).toBe(false);
      content.dispatchEvent(pointer('pointermove', 200 - 45)); // past threshold
      expect(reveal.classList.contains('armed')).toBe(true);
      content.dispatchEvent(pointer('pointermove', 200 - 10)); // dragged back under
      expect(reveal.classList.contains('armed')).toBe(false);
      content.dispatchEvent(pointer('pointerup', 200 - 10));
      expect(reveal.classList.contains('armed')).toBe(false);
    });

    it('the armed cue does not appear in the default tap mode', () => {
      const el = mount({ actionWidth: 80 });
      const content = el.shadowRoot.querySelector('.content');
      const reveal = el.shadowRoot.querySelector('.reveal');
      content.dispatchEvent(pointer('pointerdown', 200));
      content.dispatchEvent(pointer('pointermove', 200 - 45));
      expect(reveal.classList.contains('armed')).toBe(false);
    });
  });

  it('clicking the action slot in tap mode does not commit — the host owns that button', () => {
    const el = mount();
    const btn = el.querySelector('[slot="action"]');
    const onCommit = vi.fn();
    el.addEventListener('row-commit', onCommit);
    btn.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('a pointercancel mid-drag snaps back to closed, not wherever the drag left it', () => {
    const el = mount({ actionWidth: 80 });
    const content = el.shadowRoot.querySelector('.content');
    content.dispatchEvent(pointer('pointerdown', 200));
    content.dispatchEvent(pointer('pointermove', 100)); // enters 'swipe' phase, past-threshold position
    content.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true }));
    expect(el.open).toBe(false);
    expect(content.style.getPropertyValue('--swipe-x')).toBe('0px');
  });

  it('a pointercancel mid-drag on an already-open row snaps back to open, not closed', () => {
    const el = mount({ actionWidth: 80 });
    const content = el.shadowRoot.querySelector('.content');
    swipe(content, { from: 200, to: 100 }); // open it first
    content.dispatchEvent(new MouseEvent('click', { bubbles: true })); // consume the synthetic click
    expect(el.open).toBe(true);
    content.dispatchEvent(pointer('pointerdown', 100));
    content.dispatchEvent(pointer('pointermove', 150)); // drags back out, interrupted mid-flight
    content.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true }));
    expect(el.open).toBe(true);
    expect(content.style.getPropertyValue('--swipe-x')).toBe('-80px');
  });

  // .content covers .reveal, which is a solid colour, so a translucent
  // selected-row background bleeds that colour through.
  it('uses an opaque background for a selected row, not a translucent tint', () => {
    const css = mount().template();
    const rule = css.slice(css.indexOf(':host([selected]) .content'));
    const body = rule.slice(0, rule.indexOf('}'));
    expect(body).toContain('var(--color-accent-light)');
    expect(body).not.toContain('--color-accent-subtle'); // rgba — would bleed
  });

  it('the reveal background is overridable, not locked to danger', () => {
    const el = mount();
    expect(el.template()).toContain('var(--swipe-row-reveal-bg, var(--color-danger))');
  });

  describe('driven mode', () => {
    it('installs no pointer handling of its own, so a host gesture cannot be fought', () => {
      const el = mount({ actionWidth: 80, driven: true });
      const content = el.shadowRoot.querySelector('.content');
      // The exact sequence that opens a non-driven row does nothing here.
      swipe(content, { from: 200, to: 100 });
      expect(el.open).toBe(false);
      expect(content.style.getPropertyValue('--swipe-x')).toBe('');
    });

    it('opens when the host drives it past the threshold', () => {
      const el = mount({ actionWidth: 80, driven: true });
      el.swipeMove(-45);
      expect(el.shadowRoot.querySelector('.content').style.getPropertyValue('--swipe-x')).toBe('-45px');
      el.swipeEnd(-45);
      expect(el.open).toBe(true);
    });

    it('closes when the host drives it back under the threshold', () => {
      const el = mount({ actionWidth: 80, driven: true });
      el.swipeEnd(-45);
      expect(el.open).toBe(true);
      el.swipeEnd(45); // from the open base, back out past the threshold
      expect(el.open).toBe(false);
    });

    it('a short driven swipe snaps back without opening', () => {
      const el = mount({ actionWidth: 80, driven: true });
      el.swipeMove(-20);
      el.swipeEnd(-20);
      expect(el.open).toBe(false);
    });

    it('clamps the drag to the reveal width', () => {
      const el = mount({ actionWidth: 80, driven: true });
      expect(el.swipeMove(-500)).toBe(-80);
      expect(el.swipeMove(500)).toBe(0);
    });

    it('commit="release" still commits from a driven swipe', () => {
      const el = mount({ actionWidth: 80, driven: true, commit: 'release' });
      const onCommit = vi.fn();
      el.addEventListener('row-commit', onCommit);
      el.swipeEnd(-45);
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(el.open).toBe(false);
    });

    it('close() lets the host close the reveal on its own tap handling', () => {
      const el = mount({ actionWidth: 80, driven: true });
      el.swipeEnd(-45);
      expect(el.open).toBe(true);
      el.close();
      expect(el.open).toBe(false);
    });

    it('keeps the focus-reveal, which is a11y rather than pointer input', () => {
      const el = mount({ actionWidth: 80, driven: true });
      const btn = el.querySelector('[slot="action"]');
      btn.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
      expect(el.open).toBe(true);
    });

    it('does not add a tab stop of its own — the host owns keyboard entry', () => {
      const el = mount({ driven: true, selecting: true });
      expect(el.shadowRoot.querySelector('.content').hasAttribute('tabindex')).toBe(false);
    });
  });
});
