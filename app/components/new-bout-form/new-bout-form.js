import { AppElement } from '../../../_lib/core/app-element.js';
import { t } from '../../../_lib/core/strings.js';
import '../../../_lib/modules/ui/segmented-control.js';
import { escapeHtml } from '../../shared/capture/format.js';
import { FORMAT_PRESETS, DEFAULT_FORMAT_PRESET_ID, getFormatPreset, DEFAULT_PERIOD_SECONDS } from '../../store/presets.js';

// What a new bout needs before capture starts: the weapon and the format.
//
// UI tier — no store, no dispatch. The host reads `value` when the referee
// confirms and decides what to do with it; the buttons that confirm or cancel
// belong to whatever sheet the host puts this in.
//
// PUBLIC INTERFACE
//   property  value    { weapon, format: { targetScore, periodLengthSeconds,
//                      periodCount } } — read-only, resolved at the moment
//                      it is read, so custom fields typed a moment ago count
//
// Format presets are this app's configuration (store/presets.js), not shared
// schema; only the resulting `format` shape is shared.

// What a custom bout falls back to when a field is empty or junk: a sane DE
// bout, never a broken one.
const CUSTOM_FALLBACK = { targetScore: 15, periodLengthSeconds: DEFAULT_PERIOD_SECONDS, periodCount: 3 };

class NewBoutForm extends AppElement {
  template() {
    return `
      <style>
        :host { display: block; }
        /* segmented-control owns its own track/segment chrome — this is just
           an accessible, visually invisible grouping wrapper. */
        fieldset { border: none; padding: 0; margin: 0 0 var(--space-3) 0; }
        legend {
          position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip: rect(0, 0, 0, 0);
        }
        .preset-list { display: flex; flex-direction: column; gap: var(--space-2); margin-block-end: var(--space-3); }
        .preset-list button {
          text-align: start; padding: var(--space-3); border-radius: var(--radius-md);
          min-block-size: var(--touch-target);
          border: 1px solid var(--color-border); background: var(--color-bg); cursor: pointer;
          font-family: var(--font-family); font-size: var(--font-size-body); color: var(--color-text-primary);
        }
        .preset-list button[aria-pressed="true"] { border-color: var(--color-accent); background: var(--color-accent-subtle); font-weight: var(--font-weight-bold); }
        label.field { display: flex; flex-direction: column; gap: var(--space-1); font-size: var(--font-size-body); margin-block-end: var(--space-3); }
        input[type="text"] {
          padding: var(--space-2) var(--space-3); border: 1px solid var(--color-border); border-radius: var(--radius-md);
          min-block-size: var(--touch-target);
          font-size: var(--font-size-body); font-family: var(--font-family); background: var(--color-bg); color: var(--color-text-primary);
        }
      </style>
      <fieldset id="weapon-field">
        <legend>${escapeHtml(t('new-bout.weapon'))}</legend>
        <segmented-control id="weapon-control" value="foil"></segmented-control>
      </fieldset>
      <div class="preset-list" id="format-preset-list" role="group" aria-label="${escapeHtml(t('new-bout.format'))}">
        ${FORMAT_PRESETS.map(p => `<button type="button" data-format-preset="${escapeHtml(p.id)}" aria-pressed="false">${escapeHtml(t(p.labelKey))}</button>`).join('')}
      </div>
      <div id="custom-format-fields" hidden>
        <label class="field">
          ${escapeHtml(t('new-bout.target-score'))}
          <input type="text" inputmode="numeric" id="custom-target-score-input" placeholder="${escapeHtml(t('new-bout.eg-target'))}">
        </label>
        <label class="field">
          ${escapeHtml(t('new-bout.period-length'))}
          <input type="text" inputmode="numeric" id="custom-period-length-input" placeholder="${escapeHtml(t('new-bout.eg-length'))}">
        </label>
        <label class="field">
          ${escapeHtml(t('new-bout.period-count'))}
          <input type="text" inputmode="numeric" id="custom-period-count-input" placeholder="${escapeHtml(t('new-bout.eg-count'))}">
        </label>
      </div>
    `;
  }

  subscribe() {
    const sr = this.shadowRoot;
    sr.querySelector('#weapon-control').options = [
      { value: 'foil', label: t('weapon.foil') },
      { value: 'epee', label: t('weapon.epee') },
      { value: 'sabre', label: t('weapon.sabre') },
    ];
    this.listen(sr.querySelector('#format-preset-list'), 'click', e => {
      const btn = e.target.closest('button[data-format-preset]');
      if (btn) this._selectFormat(btn.dataset.formatPreset);
    });
    this._selectFormat(this._formatPresetId ?? DEFAULT_FORMAT_PRESET_ID);
  }

  get value() {
    return {
      weapon: this.shadowRoot.querySelector('#weapon-control').value,
      format: this._resolveFormat(),
    };
  }

  _selectFormat(id) {
    this._formatPresetId = id;
    const sr = this.shadowRoot;
    for (const btn of sr.querySelectorAll('[data-format-preset]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.formatPreset === id));
    }
    sr.querySelector('#custom-format-fields').hidden = id !== 'custom';
  }

  _resolveFormat() {
    const preset = getFormatPreset(this._formatPresetId);
    if (preset.format) return preset.format;

    const read = (id, fallback) => Number(this.shadowRoot.querySelector(id).value) || fallback;
    return {
      targetScore: read('#custom-target-score-input', CUSTOM_FALLBACK.targetScore),
      periodLengthSeconds: read('#custom-period-length-input', CUSTOM_FALLBACK.periodLengthSeconds),
      periodCount: read('#custom-period-count-input', CUSTOM_FALLBACK.periodCount),
    };
  }
}

customElements.define('new-bout-form', NewBoutForm);
