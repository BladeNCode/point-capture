import { AppElement } from '../../../_lib/core/app-element.js';
import { t } from '../../../_lib/core/strings.js';
import '../../../_lib/modules/ui/swipe-row.js';

// The list of bouts on the home screen, most recent first.
//
// UI tier — no store, no router. Bouts in, intents out.
//
// PUBLIC INTERFACE
//   property  bouts         the bouts to show, already filtered (no deleted
//                           ones); this sorts them newest first
//   events    bout-open     { id } — a row tapped or activated from the
//                           keyboard. Not sent for a finished bout: there is
//                           no completed-bout view yet, and dropping back into
//                           capture would invite editing a settled result.
//             bout-delete   { id } — the row's swipe action, once the row has
//                           collapsed out of the way
//
// Rows are keyed by bout id and built once each. A change to a bout updates
// that row's text in place, and a row only leaves when its bout does — so a
// score changing never rebuilds the list, and a row that is mid-swipe is not
// torn down under the referee's finger by an unrelated update.
class BoutList extends AppElement {
  template() {
    return `
      <style>
        :host { display: block; }
        ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-2); }
        /* Keeps swipe-row itself as the flex item ul's gap applies between —
           li contributes no box of its own. */
        li { display: contents; }
        /* The card chrome (surface, radius, shadow, padding) is swipe-row's
           own — this only lays out what's slotted inside it. */
        .summary { display: flex; flex-direction: column; gap: var(--space-1); }
        .top { display: flex; justify-content: space-between; align-items: baseline; gap: var(--space-2); }
        .names { font-weight: var(--font-weight-bold); font-size: var(--font-size-body); }
        .score { font-size: var(--font-size-subheading); font-weight: var(--font-weight-bold); white-space: nowrap; }
        .score .side-a { color: var(--color-side-a); }
        .score .side-b { color: var(--color-side-b); }
        .score .dash { color: var(--color-text-muted); font-weight: var(--font-weight-medium); }
        .meta { color: var(--color-text-secondary); font-size: var(--font-size-caption); display: flex; gap: var(--space-2); align-items: baseline; }
        .completed { color: var(--color-text-muted); font-size: var(--font-size-micro); margin-inline-start: auto; }
        swipe-row { cursor: pointer; }
        swipe-row:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
        /* cursor is inherited into swipe-row's shadow content, since nothing
           in there sets its own. */
        swipe-row.done { cursor: default; }
        .status-badge {
          display: inline-block;
          padding-inline: var(--space-2);
          border-radius: var(--radius-full);
          background: var(--color-accent-subtle);
          color: var(--color-text-primary);
          font-size: var(--font-size-caption);
          font-weight: var(--font-weight-medium);
        }
        .delete svg { inline-size: 20px; block-size: 20px; }
      </style>
      <ul id="bout-list"></ul>
    `;
  }

  subscribe() {
    this._rows ??= new Map();
    this._render();
  }

  get bouts() { return this._bouts ?? []; }
  set bouts(value) {
    this._bouts = [...(value ?? [])];
    this._render();
  }

  _render() {
    const list = this.shadowRoot?.querySelector('#bout-list');
    if (!list) return;

    const ordered = [...this.bouts].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
    const keep = new Set(ordered.map(b => b.id));

    for (const [id, li] of this._rows) {
      if (!keep.has(id)) {
        li.remove();
        this._rows.delete(id);
      }
    }

    // appendChild moves an existing node, so this both inserts new rows and
    // puts existing ones in order without recreating them.
    for (const bout of ordered) {
      let li = this._rows.get(bout.id);
      if (!li) {
        li = this._createRow(bout.id);
        this._rows.set(bout.id, li);
      }
      this._updateRow(li, bout);
      list.appendChild(li);
    }
  }

  // Structure only. Every piece of text goes in through textContent in
  // _updateRow — participant labels can arrive in an imported bout file, so
  // they are untrusted, and nothing here interpolates data into markup.
  _createRow(id) {
    const li = document.createElement('li');
    li.innerHTML = `
      <swipe-row tabindex="0">
        <button slot="action" class="delete">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/>
          </svg>
        </button>
        <div class="summary">
          <div class="top">
            <span class="names"></span>
            <span class="score"><span class="side-a"></span><span class="dash">–</span><span class="side-b"></span></span>
          </div>
          <div class="meta">
            <span class="weapon"></span>
            <span class="status-badge"></span>
            <span class="completed"></span>
          </div>
        </div>
      </swipe-row>
    `;
    const row = li.querySelector('swipe-row');
    row.dataset.id = id;
    row.querySelector('.delete').setAttribute('aria-label', t('home.delete-bout'));

    const open = () => {
      if (row.dataset.status === 'complete') return;
      this.dispatchEvent(new CustomEvent('bout-open', { bubbles: true, composed: true, detail: { id } }));
    };
    // A real click, not a gesture-library tap: swipe-row's own pointer
    // handling only acts on the reveal and the action slot, so a plain tap
    // on the summary bubbles a native click out here. Swiping does not.
    this.listen(row, 'click', open);
    this.listen(row, 'keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      open();
    });

    this.listen(row.querySelector('.delete'), 'click', async e => {
      // Stopped here, not at the row's own click listener: swipe-row never
      // dispatches a click from this slot itself (it is light DOM, the
      // host's own content), so without this the tap that deletes the bout
      // would also bubble into the open-on-click listener.
      e.stopPropagation();
      await row.collapse();
      this.dispatchEvent(new CustomEvent('bout-delete', { bubbles: true, composed: true, detail: { id } }));
    });
    return li;
  }

  _updateRow(li, bout) {
    const row = li.querySelector('swipe-row');
    const done = bout.status === 'complete';
    row.dataset.status = bout.status ?? '';
    row.classList.toggle('done', done);
    row.querySelector('.names').textContent = boutLabel(bout);
    row.querySelector('.side-a').textContent = String(Number(bout.scoreAfter?.A ?? 0));
    row.querySelector('.side-b').textContent = String(Number(bout.scoreAfter?.B ?? 0));
    row.querySelector('.weapon').textContent = t(`weapon.${bout.weapon}`);
    row.querySelector('.status-badge').textContent = t(`status.${bout.status}`);
    row.querySelector('.completed').textContent = done
      ? t('home.ended', { when: stamp(bout.completedAt ?? bout.lastActivityAt) })
      : '';
  }
}

// ISO-ordered, locale-independent, and therefore not a translation problem at
// all — which is why this is better than the two obvious alternatives.
//
// It used to be `27 Oct 14:32` from a hardcoded English MONTHS array, which
// was untranslatable. The reflex fix is Intl.DateTimeFormat, but that trades
// one problem for three: the field ORDER changes per locale (27 Oct / Oct 27 /
// 27.10), so the column width is no longer predictable; the exact output
// depends on the Node ICU build, which makes tests fragile; and a
// day-month-ambiguous format is genuinely unreadable to someone from the
// other convention — 10/27 versus 27/10 has no safe reading.
//
// Big-endian sidesteps all of it. Unambiguous in every locale, sorts
// lexicographically, needs no month names, and stays a fixed 16 characters so
// the score never gets pushed off the row. Nothing here reaches the string
// table because there is nothing in it to translate.
//
// UI only. Times are stored as epoch milliseconds on the event and formatted
// at render; no formatted date is ever persisted, exported, or compared.
function stamp(ms) {
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Until fencers can be named, a bout is identified by when it started —
// "Untitled bout" was the same text on every row and told you nothing.
function boutLabel(bout) {
  const a = bout.participants?.A?.label;
  const b = bout.participants?.B?.label;
  if (a || b) return t('home.vs', { a: a || t('side.A'), b: b || t('side.B') });
  return stamp(bout.createdAt) || t('home.untitled');
}

customElements.define('bout-list', BoutList);
