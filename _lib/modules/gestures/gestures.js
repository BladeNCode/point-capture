// Gestures for components, in two layers over one shared machine.
//
// The disambiguation itself — what counts as a tap vs. a swipe vs. a
// hold-then-drag, when to claim the touch sequence, when to capture the
// pointer — lives in core/pointer-gesture.js, because modal-dialog, toast and
// swipe-row need the same decisions and no module may import another module.
// Both layers here are thin adapters onto it; they used to be two separate
// copies of the machine in this file, kept in sync by hand.
//
//   Gestures(Base)            mixin — gestures on the component's host element.
//                             Override onTap / onLongPress / onSwipe /
//                             onSwipeMove / onHoldDragStart / onHoldDrag /
//                             onHoldDragEnd / onHoldDragKey.
//   Gestures.attach(el, hs)   same gesture set on a child sub-element that is
//                             not its own component — a drag handle, a slider
//                             thumb. Returns a cleanup function.
//
// See docs/gestures.md for the normalised event object and the rule of thumb
// for choosing a layer.

import { attachPointerGesture, LONG_PRESS_DELAY } from '../../core/pointer-gesture.js';

// Every handler either layer understands. A handler outside this set is dead
// at the call site but looks live, which is how a dead onTap shipped for a
// release — Gestures.attach warns on anything not listed here.
const HANDLERS = [
  'onTap', 'onLongPress', 'onSwipe', 'onSwipeMove', 'onSwipeCancel',
  'onHoldDragStart', 'onHoldDrag', 'onHoldDragEnd', 'onHoldDragKey',
];

const POINTER_HANDLERS = HANDLERS.filter(name => name !== 'onHoldDragKey');

// Arrow-key parity for hold-drag, which has no keyboard equivalent otherwise.
function attachHoldDragKeys(element, getHandler, { guardTarget } = {}) {
  const onKeyDown = (e) => {
    // Only the element itself, never a shadow-DOM child: composedPath()[0] is
    // the real target before retargeting.
    if (guardTarget && e.composedPath()[0] !== element) return;
    if (e.key === 'ArrowLeft')  getHandler()?.('left');
    if (e.key === 'ArrowRight') getHandler()?.('right');
  };
  element.addEventListener('keydown', onKeyDown);
  return () => element.removeEventListener('keydown', onKeyDown);
}

export const Gestures = (Base) => class extends Base {
  connectedCallback() {
    super.connectedCallback?.();

    // Collected from the instance so a subclass's overrides are what drive the
    // machine, and bound so handlers see the component as `this`.
    const handlers = {};
    for (const name of POINTER_HANDLERS) {
      if (typeof this[name] === 'function') handlers[name] = this[name].bind(this);
    }

    if (Object.keys(handlers).length) {
      this._detachGesture = attachPointerGesture(this, handlers);
    }

    if (typeof this.onHoldDragKey === 'function') {
      this._detachGestureKeys = attachHoldDragKeys(
        this,
        () => this.onHoldDragKey?.bind(this),
        { guardTarget: true },
      );
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback?.();
    this._detachGesture?.();
    this._detachGesture = null;
    this._detachGestureKeys?.();
    this._detachGestureKeys = null;
  }
};

Gestures.attach = (element, handlers) => {
  for (const key of Object.keys(handlers)) {
    if (!HANDLERS.includes(key)) {
      console.warn(`Gestures.attach: unknown handler "${key}" — it will never fire. Expected one of: ${HANDLERS.join(', ')}`);
    }
  }

  // stopPropagation keeps a child's gesture state independent of an ancestor's:
  // it stops the ancestor's pointerdown listener only, so child clicks — a
  // separate event — are unaffected. selectNone unconditionally, matching what
  // a drag handle or slider thumb always wants.
  const detachPointer = attachPointerGesture(element, handlers, {
    stopPropagation: true,
    selectNone: true,
  });

  // A hold-drag target is made focusable either way, so it is reachable at all
  // without a pointer; onHoldDragKey alone also counts, since a keyboard-only
  // consumer is legitimate and keying off the drag handlers alone once made it
  // a dead control.
  const wantsKeys = !!(handlers.onHoldDragStart || handlers.onHoldDrag ||
                       handlers.onHoldDragEnd || handlers.onHoldDragKey);
  let detachKeys = null;
  if (wantsKeys) {
    if (!element.hasAttribute('tabindex')) element.setAttribute('tabindex', '0');
    detachKeys = attachHoldDragKeys(element, () => handlers.onHoldDragKey);
  }

  return () => {
    detachPointer();
    detachKeys?.();
  };
};

export { LONG_PRESS_DELAY };
