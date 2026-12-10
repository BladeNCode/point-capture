// One pointer-sequence disambiguator for the whole library.
//
// Deciding what a touch "is" — a tap, a press, a swipe, a hold-then-drag — is
// the same problem everywhere, and getting it wrong is expensive: the ordering
// of the axis claim, the 18px classification threshold, and the deliberate
// delay of setPointerCapture until the gesture is confirmed were each
// established on-device after a real bug. That knowledge belongs in one place.
//
// It lives in core/ rather than modules/gestures/ for the same reason
// core/scroll-claim.js does: no module may import another module, so anything
// several modules need has to sit below them all. Before this existed, four
// files carried their own copy of the machine — modules/gestures/ twice over
// (the mixin and Gestures.attach), plus modal-dialog, toast and swipe-row.
//
// Handler names are the library's shared gesture vocabulary, the same set
// modules/gestures/ exposes to components:
//
//   onTap(e)            a press and release that never became a drag
//   onLongPress(e)      held past `longPressDelay` without moving; no drag follows
//   onSwipeMove(e)      movement-activated drag, every move
//   onSwipe(e)          movement-activated drag, on release (carries velocity)
//   onSwipeCancel(e)    movement-activated drag, interrupted — put it back
//   onHoldDragStart(e)  hold-activated drag, on activation
//   onHoldDrag(e)       hold-activated drag, every move
//   onHoldDragEnd(e)    hold-activated drag, on release
//
// onLongPress and onHoldDragStart share the hold timer; a consumer declaring
// both gets the drag, since it is the more specific of the two. Declaring
// onSwipe* and onHoldDrag* together is supported and is the interesting case:
// the hold timer and the movement classifier race, so staying still yields a
// hold-drag and moving first yields a swipe.

import { attachScrollClaim, dominantAxis } from './scroll-claim.js';

// Euclidean movement that ends tap-hood and classifies the gesture.
export const TAP_THRESHOLD = 18;

// Applies only when nothing competes with the press — no swipe and no
// hold-drag to disambiguate against. 18px is well inside hand tremor over a
// 500ms hold, and under the tighter bound a long press on a hold-to-score
// surface silently cancelled and fired neither onLongPress nor onTap.
export const LONG_PRESS_MOVE_THRESHOLD = 56;

export const LONG_PRESS_DELAY = 500;

const HAPTIC_MS = 40;

/**
 * @param {Element} element
 * @param {object}  handlers  any subset of the vocabulary above
 * @param {object}  [options]
 * @param {'x'|'y'} [options.axis='x']   axis this gesture owns; the other is
 *   left to the browser, both in touch-action and in the scroll claim
 * @param {boolean} [options.stopPropagation=false]  stop pointerdown reaching
 *   an ancestor's own gesture, so a child's gesture state stays independent
 * @param {boolean} [options.selectNone]  set user-select:none; defaults to
 *   true when a press or hold-drag handler is present
 * @param {boolean} [options.haptic=true] vibrate on hold-drag activation
 * @param {number}  [options.longPressDelay=LONG_PRESS_DELAY]
 * @param {number|(() => number)} [options.threshold]  movement that classifies
 *   the gesture. Defaults to TAP_THRESHOLD (18px) with a swipe or hold-drag,
 *   LONG_PRESS_MOVE_THRESHOLD otherwise. The 18px default is there to protect
 *   taps: commit sooner and an ordinary tap with a little finger roll becomes a
 *   swipe. Lower it only on a surface with nothing tappable on it, where the
 *   wait is pure lag — a sheet's drag handle wants ~0, and feels glued for 18px
 *   otherwise. Pass a function when the answer depends on state that changes
 *   after attach; it is read at pointerdown, not here.
 * @param {boolean} [options.claimImmediately=false]  claim the axis from
 *   pointerdown instead of waiting for movement to resolve a direction. For a
 *   surface that owns its axis outright and has no diagonal ambiguity to
 *   resolve — a sheet's drag handle is vertical and nothing else. Waiting there
 *   means a hard flick can start a fling before the first move is classified.
 * @param {(e: PointerEvent) => boolean} [options.beforeStart]  return false to
 *   not track this sequence at all. For a surface that owns a gesture but must
 *   leave some of its own children alone — an interactive control, a nested
 *   horizontal scroller. Runs before any state exists, which is the only point
 *   at which declining is free.
 * @returns {() => void} detach
 */
export function attachPointerGesture(element, handlers = {}, {
  axis = 'x',
  stopPropagation = false,
  selectNone,
  haptic = true,
  longPressDelay = LONG_PRESS_DELAY,
  threshold,
  claimImmediately = false,
  beforeStart,
} = {}) {
  const has = name => typeof handlers[name] === 'function';

  const hasSwipe    = has('onSwipe') || has('onSwipeMove') || has('onSwipeCancel');
  const hasHoldDrag = has('onHoldDragStart') || has('onHoldDrag') || has('onHoldDragEnd');
  const hasPress    = has('onLongPress');
  const movesContent = hasSwipe || hasHoldDrag;

  let g = null;
  let holdTimer = null;

  const call = (name, ...args) => handlers[name]?.(...args);

  // touch-action declares which axes the BROWSER keeps, and is read before any
  // handler runs — so it is static, never set from inside a pointer handler.
  // Never 'none': that takes both axes, so a flick still starts a fling with
  // nothing to move, which then runs invisibly and spends the user's next tap
  // cancelling itself.
  //
  // Only a swipe concedes an axis up front, because a swipe is claimed from
  // the first movement and the compositor would otherwise take a diagonal one
  // on its own thread. A hold-drag stays 'manipulation': nothing should happen
  // until the hold completes, so the page must still scroll freely during the
  // wait, and the gesture claims the sequence on activation instead.
  const priorTouchAction = element.style.touchAction;
  const priorUserSelect = element.style.userSelect;
  element.style.touchAction = hasSwipe
    ? (axis === 'x' ? 'pan-y pinch-zoom' : 'pan-x pinch-zoom')
    : 'manipulation';
  if (selectNone ?? (hasPress || hasHoldDrag)) element.style.userSelect = 'none';

  const defaultThreshold = () =>
    (hasSwipe || hasHoldDrag) ? TAP_THRESHOLD : LONG_PRESS_MOVE_THRESHOLD;
  const resolveThreshold = () => {
    const named = typeof threshold === 'function' ? threshold() : threshold;
    return named ?? defaultThreshold();
  };

  // A second finger on the same element delivers its own pointermove events
  // here. Without this they were read as the first finger's, so a two-finger
  // touch — a pinch attempt, or a stray thumb — made the gesture jump to the
  // other finger's coordinates. touch-action keeps pinch-zoom and the scroll
  // claim already ignores multi-touch, so the browser still handles the pinch;
  // this just stops us also acting on it.
  const isOurPointer = (e) => !g || e.pointerId === undefined || e.pointerId === g.pointerId;

  const removeInflight = () => {
    element.removeEventListener('pointermove', onMove);
    element.removeEventListener('pointerup', onUp);
    element.removeEventListener('pointercancel', onCancel);
  };

  // Named for the axis the gesture owns, never from dx alone: a vertical
  // gesture reading dx reported 'left'/'right' for sideways drift it had
  // already decided not to act on, and null for the direction it did mean.
  const directionOf = (dx, dy) => (axis === 'x'
    ? (dx > 0 ? 'right' : dx < 0 ? 'left' : null)
    : (dy > 0 ? 'down' : dy < 0 ? 'up' : null));

  const makeEvent = (gesture, type, endX, endY, dx, dy, extra = {}) => ({
    type,
    startX: gesture.startX, startY: gesture.startY,
    endX, endY, dx, dy,
    distance: Math.sqrt(dx * dx + dy * dy),
    duration: Date.now() - gesture.startTime,
    direction: directionOf(dx, dy),
    velocity: null,
    originalEvent: gesture.originalEvent,
    ...extra,
  });

  // Tap and long press report no direction — they are points, not vectors.
  const makeStaticEvent = (gesture, type, endX, endY) =>
    makeEvent(gesture, type, endX, endY, endX - gesture.startX, endY - gesture.startY, { direction: null });

  // The off-axis delta is zeroed: the gesture committed to one axis, so
  // movement on the other is noise the consumer must not act on.
  const swipeMoveEvent = (gesture, e, dx, dy) => (axis === 'x'
    ? makeEvent(gesture, 'swipemove', e.clientX, gesture.startY, dx, 0)
    : makeEvent(gesture, 'swipemove', gesture.startX, e.clientY, 0, dy));

  const onDown = (e) => {
    if (e.button !== 0) return;
    if (beforeStart && beforeStart(e) === false) return;
    if (stopPropagation) e.stopPropagation();
    // Deliberately no setPointerCapture here: capturing on pointerdown
    // redirects click to the captured element and breaks clicks on
    // interactive children. Capture waits for confirmation below.
    g = {
      startX: e.clientX, startY: e.clientY,
      startTime: Date.now(),
      pointerId: e.pointerId,
      phase: 'tracking', // 'tracking' | 'swipe' | 'holdDrag' | 'cancelled'
      // undefined = undecided, true = ours, false = conceded
      claim: claimImmediately ? true : undefined,
      // Resolved per sequence, not per attach: a consumer's threshold can
      // depend on state that changes after it attached. A press with nothing
      // competing gets the looser bound unless a threshold was named.
      limit: resolveThreshold(),
      originalEvent: e,
    };
    element.addEventListener('pointermove', onMove);
    element.addEventListener('pointerup', onUp);
    element.addEventListener('pointercancel', onCancel);

    if (!hasHoldDrag && !hasPress) return;
    holdTimer = setTimeout(() => {
      if (g?.phase !== 'tracking') return;
      if (hasHoldDrag) {
        g.phase = 'holdDrag';
        // The hold completed without movement, so the browser has not begun
        // scrolling and the next touchmove is still ours to take.
        g.claim = true;
        element.setPointerCapture(g.pointerId);
        if (haptic) navigator.vibrate?.(HAPTIC_MS);
        call('onHoldDragStart', makeEvent(g, 'holddragstart', g.startX, g.startY, 0, 0));
      } else {
        g.phase = 'cancelled';
        // Same pulse as hold-drag activation: both are a confirmed hold, and
        // one constant beats each consumer inventing its own duration.
        if (haptic) navigator.vibrate?.(HAPTIC_MS);
        call('onLongPress', makeStaticEvent(g, 'longpress', g.startX, g.startY));
      }
    }, longPressDelay);
  };

  const onMove = (e) => {
    if (!g || !isOurPointer(e)) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    // Decided first and on its own, smaller threshold: by the time an 18px
    // classification is confirmed the browser has already committed, and a
    // fling it started outlives the gesture to eat the next tap.
    if (g.claim === undefined && movesContent) {
      const moved = dominantAxis(dx, dy);
      if (moved) g.claim = moved === axis;
    }

    if (g.phase === 'holdDrag') {
      call('onHoldDrag', makeEvent(g, 'holddrag', e.clientX, e.clientY, dx, dy));
      return;
    }
    if (g.phase === 'swipe') {
      call('onSwipeMove', swipeMoveEvent(g, e, dx, dy));
      return;
    }
    if (g.phase !== 'tracking') return;

    if (Math.sqrt(dx * dx + dy * dy) <= g.limit) return;
    clearTimeout(holdTimer);

    const ownAxisMoved = axis === 'x' ? Math.abs(dx) > Math.abs(dy) : Math.abs(dy) > Math.abs(dx);

    if (hasSwipe) {
      if (!ownAxisMoved) { concede(); return; }
      element.setPointerCapture(e.pointerId);
      g.phase = 'swipe';
      call('onSwipeMove', swipeMoveEvent(g, e, dx, dy));
      return;
    }
    if (hasHoldDrag) {
      // Movement off our axis is someone else's; movement along it keeps
      // tracking so the hold timer still has a chance to fire.
      if (!ownAxisMoved) concede();
      return;
    }
    g.phase = 'cancelled';
  };

  // Release the axis so the browser can have it back: an early twitch along
  // our axis may already have claimed it, and onUp will not run to clear it
  // once the in-flight listeners are gone.
  const concede = () => {
    g.phase = 'cancelled';
    g.claim = false;
    removeInflight();
  };

  const onUp = (e) => {
    if (!isOurPointer(e)) return;
    clearTimeout(holdTimer);
    removeInflight();
    const ended = g;
    g = null;
    if (!ended) return;

    if (ended.phase === 'holdDrag') {
      call('onHoldDragEnd', makeEvent(
        ended, 'holddragend', e.clientX, e.clientY,
        e.clientX - ended.startX, e.clientY - ended.startY,
      ));
      return;
    }

    if (ended.phase === 'swipe') {
      // Suppress the browser's synthetic click after a real drag: on Android
      // Chrome, double-tap disambiguation can otherwise delay or misfire click
      // on unrelated elements even with manipulation set on every ancestor.
      e.preventDefault();
      const dx = e.clientX - ended.startX;
      const dy = e.clientY - ended.startY;
      const own = axis === 'x' ? dx : dy;
      const duration = Date.now() - ended.startTime;
      call('onSwipe', makeEvent(
        ended, 'swipe',
        axis === 'x' ? e.clientX : ended.startX,
        axis === 'x' ? ended.startY : e.clientY,
        axis === 'x' ? dx : 0,
        axis === 'x' ? 0 : dy,
        { velocity: duration > 0 ? Math.abs(own) / duration : 0 },
      ));
      return;
    }

    if (ended.phase === 'cancelled') return;

    call('onTap', makeStaticEvent(ended, 'tap', e.clientX, e.clientY));
  };

  // An interrupted drag has moved content that nothing else will put back —
  // the consumer never sees a release, so it must be told the gesture died or
  // it is left mid-transform.
  const onCancel = (e) => {
    if (!isOurPointer(e)) return;
    clearTimeout(holdTimer);
    removeInflight();
    const ended = g;
    g = null;
    if (ended?.phase === 'holdDrag') {
      call('onHoldDragEnd', makeEvent(ended, 'holddragend', ended.startX, ended.startY, 0, 0));
    } else if (ended?.phase === 'swipe') {
      call('onSwipeCancel', makeEvent(ended, 'swipecancel', ended.startX, ended.startY, 0, 0));
    }
  };

  element.addEventListener('pointerdown', onDown);

  // Registered permanently, never per-gesture on pointerdown: Chrome only
  // leaves touchmove cancelable when a blocking listener already existed as
  // the sequence began. See core/scroll-claim.js.
  const removeScrollClaim = movesContent
    ? attachScrollClaim(element, () => g?.claim === true)
    : null;

  const detach = () => {
    clearTimeout(holdTimer);
    removeInflight();
    removeScrollClaim?.();
    element.removeEventListener('pointerdown', onDown);
    // Restore what attaching changed. A consumer that attaches and detaches
    // with its own state — modal-dialog's body only owns the horizontal axis
    // while it has tabs — would otherwise leave an axis conceded for a gesture
    // that is no longer there, and touch-action intersects down the whole
    // ancestor chain.
    element.style.touchAction = priorTouchAction;
    element.style.userSelect = priorUserSelect;
    g = null;
  };

  // Abort an in-flight sequence while staying attached for the next one. The
  // owner sometimes knows the gesture is over before the pointer does — a sheet
  // closed by Escape mid-drag still has a finger down on its handle, and the
  // pointerup that eventually arrives must not be acted on.
  detach.cancel = () => {
    clearTimeout(holdTimer);
    removeInflight();
    g = null;
  };

  return detach;
}
