import { AppElement } from '../../_lib/core/app-element.js';
import { t } from '../../_lib/core/strings.js';
import { withUndo } from '../../_lib/modules/toast/undo.js';
import { dispatch } from '../../_lib/core/store/store.js';
import { navigate } from '../../_lib/core/router/router.js';
import { DEFAULT_PRESET_ID } from '../store/presets.js';
import { uuid } from '../store/uuid.js';
import { escapeHtml } from '../shared/capture/format.js';
import { BOUT_CREATED, BOUT_DELETED, BOUT_RESTORED } from '../shared/vocabulary/events.js';
import { REASON_DISCARDED, REASON_UNDO } from '../shared/vocabulary/reasons.js';
import '../components/bout-list/bout-list.js';
import '../components/new-bout-form/new-bout-form.js';

// The home route: the bout list and the new-bout sheet. Wiring only — the
// list and the form are UI components; this page owns the store reads, the
// dispatches and the navigation.
class HomePage extends AppElement {
  template() {
    return `
      <style>
        :host { display: block; }
        main {
          padding: var(--space-4);
          padding-block-end: calc(var(--space-4) + var(--safe-area-bottom, 0px));
          max-inline-size: 600px;
          margin-inline: auto;
          display: flex;
          flex-direction: column;
          gap: var(--space-4);
        }
        .empty {
          color: var(--color-text-secondary);
          font-size: var(--font-size-body);
          text-align: center;
          padding-block: var(--space-6);
        }
        button.primary {
          background: var(--color-accent);
          color: var(--color-on-accent);
          border: none;
          border-radius: var(--radius-md);
          padding: var(--space-2) var(--space-4);
          font-size: var(--font-size-body);
          font-family: var(--font-family);
          font-weight: var(--font-weight-bold);
          min-block-size: var(--touch-target);
          cursor: pointer;
        }
        button.secondary {
          background: var(--color-surface);
          color: var(--color-text-primary);
          border: 1px solid var(--color-border);
          border-radius: var(--radius-md);
          padding: var(--space-2) var(--space-4);
          font-size: var(--font-size-body);
          font-family: var(--font-family);
          min-block-size: var(--touch-target);
          cursor: pointer;
        }
      </style>
      <app-header label="${escapeHtml(t('app.name'))}">
        <button slot="action" class="primary" id="new-bout-btn">${escapeHtml(t('home.new-bout'))}</button>
      </app-header>
      <main>
        <bout-list id="bout-list"></bout-list>
        <p class="empty" id="empty-msg" hidden>${escapeHtml(t('home.empty'))}</p>
      </main>

      <modal-dialog id="new-bout-modal" aria-label="${escapeHtml(t('new-bout.title'))}">
        <new-bout-form id="new-bout-form"></new-bout-form>
        <button slot="footer" class="secondary" id="cancel-new-bout-btn">${escapeHtml(t('new-bout.cancel'))}</button>
        <button slot="footer" class="primary" id="start-btn">${escapeHtml(t('new-bout.start'))}</button>
      </modal-dialog>
    `;
  }

  subscribe() {
    const sr = this.shadowRoot;
    const list = sr.querySelector('#bout-list');
    const modal = sr.querySelector('#new-bout-modal');

    this.watch('bouts', bouts => {
      const visible = Object.values(bouts ?? {}).filter(b => !b.deleted);
      list.bouts = visible;
      sr.querySelector('#empty-msg').hidden = visible.length > 0;
    });

    this.listen(sr.querySelector('#new-bout-btn'), 'click', () => modal.show());
    this.listen(sr.querySelector('#cancel-new-bout-btn'), 'click', () => modal.close());
    this.listen(sr.querySelector('#start-btn'), 'click', () => this._startBout());

    // Unfinished bouts reopen exactly where they were left — score, cards and
    // clock all restore.
    this.listen(list, 'bout-open', e => navigate(`/bout/${e.detail.id}/capture`));
    this.listen(list, 'bout-delete', e => {
      const { id } = e.detail;
      withUndo({
        getSnapshot: () => null,
        apply: () => dispatch(BOUT_DELETED, { targetId: id, reason: REASON_DISCARDED }),
        restore: () => dispatch(BOUT_RESTORED, { targetId: id, reason: REASON_UNDO }),
        message: t('home.deleted'),
        undoLabel: t('home.undo'),
      });
    });
  }

  async _startBout() {
    const sr = this.shadowRoot;
    const { weapon, format } = sr.querySelector('#new-bout-form').value;
    const boutId = uuid();

    // Capture depth isn't a per-bout question while the app is scoped to
    // refereeing — every bout uses the simple entry path. The field stays on
    // the event so the richer presets can return without a migration.
    sr.querySelector('#new-bout-modal').close();
    // Awaited, so the capture screen opens on a bout that exists. Not relied
    // on for correctness — <bout-capture> accepts its data in any order — but
    // it avoids a frame with no bout on screen.
    await dispatch(BOUT_CREATED, {
      boutId,
      weapon,
      participants: {},
      presetId: DEFAULT_PRESET_ID,
      format,
    });
    navigate(`/bout/${boutId}/capture`);
  }
}

customElements.define('home-page', HomePage);
