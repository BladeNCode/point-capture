// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { attachPointerGesture, TAP_THRESHOLD, LONG_PRESS_DELAY } from './pointer-gesture.js';

// happy-dom implements neither of these; pointer capture is not exercised here.
HTMLElement.prototype.setPointerCapture = () => {};
HTMLElement.prototype.releasePointerCapture = () => {};
navigator.vibrate = () => {};

// modules/gestures/gestures.test.js already covers this machine exhaustively
// through both of its public layers. These tests cover what only the primitive
// itself exposes: the axis option (modal-dialog owns 'y', everything else owns
// 'x'), and the interrupted-swipe notification.

let el;
let detach;

beforeEach(() => {
  el = document.createElement('div');
  document.body.appendChild(el);
});

afterEach(() => {
  detach?.();
  detach = null;
  document.body.innerHTML = '';
});

const down = (x, y = 0) => el.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerId: 1, clientX: x, clientY: y, bubbles: true, cancelable: true }));
const move = (x, y = 0) => el.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: x, clientY: y, bubbles: true, cancelable: true }));
const up = (x, y = 0) => el.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: x, clientY: y, bubbles: true, cancelable: true }));
const cancel = () => el.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true }));

describe('attachPointerGesture — axis ownership', () => {
  it('a vertical-axis gesture concedes pan-x, not pan-y', () => {
    detach = attachPointerGesture(el, { onSwipeMove: () => {} }, { axis: 'y' });
    expect(el.style.touchAction).toBe('pan-x pinch-zoom');
  });

  it('a horizontal-axis gesture concedes pan-y', () => {
    detach = attachPointerGesture(el, { onSwipeMove: () => {} }, { axis: 'x' });
    expect(el.style.touchAction).toBe('pan-y pinch-zoom');
  });

  it('a hold-drag stays permissive so the page scrolls during the hold wait', () => {
    detach = attachPointerGesture(el, { onHoldDragStart: () => {} });
    expect(el.style.touchAction).toBe('manipulation');
  });

  it('a tap-only gesture never takes an axis', () => {
    detach = attachPointerGesture(el, { onTap: () => {} });
    expect(el.style.touchAction).toBe('manipulation');
  });

  it('an axis-y gesture classifies a vertical drag as its own', () => {
    const onSwipeMove = vi.fn();
    detach = attachPointerGesture(el, { onSwipeMove }, { axis: 'y' });
    down(0, 0);
    move(0, TAP_THRESHOLD + 10);
    expect(onSwipeMove).toHaveBeenCalled();
  });

  it('reports the release along the axis it owns, not always horizontally', () => {
    const onSwipe = vi.fn();
    detach = attachPointerGesture(el, { onSwipe }, { axis: 'y' });
    down(0, 0);
    move(0, 60);
    up(0, 60);
    expect(onSwipe).toHaveBeenCalledWith(expect.objectContaining({
      dy: 60, dx: 0, distance: 60, direction: 'down',
    }));
    // Not asserting velocity > 0: a synthetic down and up can land in the same
    // millisecond, which makes duration 0 and the velocity legitimately 0.
    expect(onSwipe.mock.calls[0][0].velocity).not.toBeNaN();
  });

  // direction used to be read off dx for every handler, so a vertical gesture
  // reported null for the direction it meant — and 'left'/'right' for sideways
  // drift it had already decided not to act on.
  it('names the direction along the axis it owns, in every handler', () => {
    const moves = [];
    const ends = [];
    detach = attachPointerGesture(el, {
      onSwipeMove: e => moves.push(e.direction),
      onSwipe: e => ends.push(e.direction),
    }, { axis: 'y' });

    down(0, 0);
    move(0, 60);          // downward
    up(0, 60);
    expect(moves[0]).toBe('down');
    expect(ends[0]).toBe('down');

    down(0, 100);
    move(0, 40);          // upward
    up(0, 40);
    expect(moves.at(-1)).toBe('up');
    expect(ends.at(-1)).toBe('up');
  });

  it('a horizontal gesture still names left and right', () => {
    const seen = [];
    detach = attachPointerGesture(el, { onSwipeMove: e => seen.push(e.direction) }, { axis: 'x' });
    down(100, 0);
    move(40, 0);
    expect(seen.at(-1)).toBe('left');
    up(40, 0);
  });

  it('never reports an off-axis direction for sideways drift during a vertical drag', () => {
    const seen = [];
    detach = attachPointerGesture(el, { onSwipeMove: e => seen.push(e) }, { axis: 'y' });
    down(0, 0);
    move(25, 60); // mostly down, but drifting right
    const e = seen.at(-1);
    expect(e.direction).toBe('down'); // not 'right'
    expect(e.dx).toBe(0);             // and the off-axis delta is not passed through
    up(25, 60);
  });

  it('an axis-y gesture ignores a horizontal drag', () => {
    const onSwipeMove = vi.fn();
    detach = attachPointerGesture(el, { onSwipeMove }, { axis: 'y' });
    down(0, 0);
    move(TAP_THRESHOLD + 10, 0);
    expect(onSwipeMove).not.toHaveBeenCalled();
  });
});

describe('attachPointerGesture — multi-touch', () => {
  const otherPointer = (type, x, y = 0) => el.dispatchEvent(
    new PointerEvent(type, { button: 0, pointerId: 99, clientX: x, clientY: y, bubbles: true, cancelable: true })
  );

  it('ignores a second finger instead of jumping to its coordinates', () => {
    const seen = [];
    detach = attachPointerGesture(el, { onSwipeMove: e => seen.push(e.dx) });
    down(100);
    move(100 - TAP_THRESHOLD - 10); // first finger drags left
    const afterFirst = seen.at(-1);

    otherPointer('pointermove', 500); // a stray second finger, far away
    expect(seen.at(-1)).toBe(afterFirst); // no extra move reported

    up(100 - TAP_THRESHOLD - 10);
  });

  it('a second finger lifting does not end the first finger\'s gesture', () => {
    const ends = [];
    detach = attachPointerGesture(el, { onSwipeMove: () => {}, onSwipe: e => ends.push(e.dx) });
    down(100);
    move(100 - TAP_THRESHOLD - 10);

    otherPointer('pointerup', 500);
    expect(ends).toHaveLength(0); // still dragging

    up(100 - TAP_THRESHOLD - 10);
    expect(ends).toHaveLength(1);
  });
});

describe('attachPointerGesture — interrupted swipe', () => {
  it('notifies onSwipeCancel when a drag is interrupted mid-flight', () => {
    const onSwipeCancel = vi.fn();
    detach = attachPointerGesture(el, { onSwipeMove: () => {}, onSwipeCancel });
    down(100);
    move(100 - TAP_THRESHOLD - 10);
    cancel();
    expect(onSwipeCancel).toHaveBeenCalledTimes(1);
  });

  it('does not fire onSwipeCancel for a plain press that never became a drag', () => {
    const onSwipeCancel = vi.fn();
    detach = attachPointerGesture(el, { onSwipeMove: () => {}, onSwipeCancel });
    down(100);
    cancel();
    expect(onSwipeCancel).not.toHaveBeenCalled();
  });

  it('does not fire onSwipeCancel on a normal release', () => {
    const onSwipeCancel = vi.fn();
    const onSwipe = vi.fn();
    detach = attachPointerGesture(el, { onSwipe, onSwipeCancel });
    down(100);
    move(100 - TAP_THRESHOLD - 10);
    up(100 - TAP_THRESHOLD - 10);
    expect(onSwipe).toHaveBeenCalledTimes(1);
    expect(onSwipeCancel).not.toHaveBeenCalled();
  });
});

describe('attachPointerGesture — haptics on a confirmed hold', () => {
  it('pulses on long press, the same as on hold-drag activation', () => {
    const spy = vi.spyOn(navigator, 'vibrate');
    vi.useFakeTimers();
    detach = attachPointerGesture(el, { onLongPress: () => {} });
    down(0);
    vi.advanceTimersByTime(LONG_PRESS_DELAY);
    expect(spy).toHaveBeenCalledWith(40);
    vi.useRealTimers();
    spy.mockRestore();
  });

  it('can be opted out of', () => {
    const spy = vi.spyOn(navigator, 'vibrate');
    vi.useFakeTimers();
    detach = attachPointerGesture(el, { onLongPress: () => {} }, { haptic: false });
    down(0);
    vi.advanceTimersByTime(LONG_PRESS_DELAY);
    expect(spy).not.toHaveBeenCalled();
    vi.useRealTimers();
    spy.mockRestore();
  });
});

describe('attachPointerGesture — detach', () => {
  it('stops responding to pointerdown once detached', () => {
    const onTap = vi.fn();
    const stop = attachPointerGesture(el, { onTap });
    stop();
    down(0);
    up(0);
    expect(onTap).not.toHaveBeenCalled();
  });
});
