import { AppElement } from '../../_lib/core/app-element.js';
import { dispatch } from '../../_lib/core/store/store.js';
import { navigate } from '../../_lib/core/router/router.js';
import { toast } from '../../_lib/modules/toast/toast.js';
import { t } from '../../_lib/core/strings.js';
import { loadSoundPrefs, saveSoundPrefs, WARNING_MARKS } from '../store/sound-prefs.js';
import '../shared/capture/bout-capture.js';

// The capture route: wiring between this app's store and the shared capture
// screen, and nothing else. Everything a referee sees and does lives in
// <bout-capture> (fencing-shared), which knows no store — this page reads the
// bout's four slices out of Point Capture's flat state, hands them in, and
// writes back whatever comes out.
//
// What stays here is exactly what is Point Capture's own business: where its
// bouts live in state, that clock-sound preferences are kept per device in
// localStorage, and where "back" goes.
class CapturePage extends AppElement {
  template() {
    return `
      <style>:host { display: block; }</style>
      <main>
        <bout-capture id="capture"></bout-capture>
      </main>
    `;
  }

  subscribe() {
    const boutId = this.params?.id;
    const capture = this.shadowRoot.querySelector('#capture');

    capture.warnMarks = WARNING_MARKS;
    capture.soundPrefs = loadSoundPrefs();

    // Order matters: the bout first, because its format sets the period
    // length the clock is restored against.
    this.watch('bouts', m => { capture.bout = m?.[boutId]; });
    this.watch('clockByBout', m => { capture.clock = m?.[boutId]; });
    this.watch('touchesByBout', m => { capture.touches = m?.[boutId] ?? []; });
    this.watch('officiatingByBout', m => { capture.officiating = m?.[boutId] ?? []; });

    this.listen(capture, 'bout-events', e => this._write(e.detail.events));
    this.listen(capture, 'sound-prefs-change', e => { capture.soundPrefs = saveSoundPrefs(e.detail.prefs); });
    this.listen(capture, 'capture-exit', () => navigate('/'));
  }

  // Every batch joins one queue. dispatch() itself keeps call order (each
  // write is its own readwrite transaction, which IndexedDB runs in creation
  // order), but a batch awaits between its events, so without the queue a
  // second act could land between a red card and its point. The queue keeps
  // each batch contiguous.
  //
  // A failed write is reported and the rest of its batch abandoned (a red
  // card's point must not land without its card), but the queue itself keeps
  // going — otherwise one IDB error would silently drop every later act.
  _write(events) {
    const batch = (this._writes ?? Promise.resolve()).then(async () => {
      for (const { type, payload, at } of events) {
        await dispatch(type, payload, at);
      }
    });
    this._writes = batch.catch(err => {
      console.error('Point Capture: an event could not be saved', err);
      toast(t('capture.toast.save-failed'), 'error');
    });
    return batch;
  }
}

customElements.define('capture-page', CapturePage);
