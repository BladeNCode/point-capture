// @vitest-environment happy-dom
// No store: the form only reports what was chosen. That the page turns it
// into a bout:created is covered in tests/unit/home-page.test.js.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import './new-bout-form.js';

describe('new-bout-form', () => {
  let el;
  const $ = sel => el.shadowRoot.querySelector(sel);

  beforeEach(() => {
    el = document.createElement('new-bout-form');
    document.body.appendChild(el);
  });

  afterEach(() => { document.body.innerHTML = ''; });

  it('defaults to a foil pool bout', () => {
    expect(el.value).toEqual({ weapon: 'foil', format: { targetScore: 5, periodLengthSeconds: 180, periodCount: 1 } });
  });

  it('reports the weapon chosen', () => {
    $('#weapon-control').shadowRoot.querySelector('input[value="sabre"]').click();
    expect(el.value.weapon).toBe('sabre');
  });

  it('reads the custom fields at the moment it is asked', () => {
    $('[data-format-preset="custom"]').click();
    $('#custom-target-score-input').value = '10';
    $('#custom-period-length-input').value = '240';
    $('#custom-period-count-input').value = '2';
    expect(el.value.format).toEqual({ targetScore: 10, periodLengthSeconds: 240, periodCount: 2 });
  });

  it('shows the custom fields only for Custom', () => {
    expect($('#custom-format-fields').hidden).toBe(true);
    $('[data-format-preset="custom"]').click();
    expect($('#custom-format-fields').hidden).toBe(false);
    $('[data-format-preset="de"]').click();
    expect($('#custom-format-fields').hidden).toBe(true);
  });
});
