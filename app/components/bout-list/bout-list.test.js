// @vitest-environment happy-dom
// No store: bouts in, intents out. The delete-with-undo flow end to end is in
// tests/unit/home-page.test.js.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import './bout-list.js';

HTMLElement.prototype.setPointerCapture = () => {};
HTMLElement.prototype.releasePointerCapture = () => {};

const bout = over => ({
  id: 'b1', weapon: 'foil', status: 'in-progress', createdAt: 1, scoreAfter: { A: 0, B: 0 }, participants: {}, ...over,
});

describe('bout-list', () => {
  let el;
  const rows = () => [...el.shadowRoot.querySelectorAll('swipe-row')];

  beforeEach(() => {
    el = document.createElement('bout-list');
    document.body.appendChild(el);
  });

  afterEach(() => { document.body.innerHTML = ''; });

  it('lists newest first', () => {
    el.bouts = [bout({ id: 'old', createdAt: 1 }), bout({ id: 'new', createdAt: 2 })];
    expect(rows().map(r => r.dataset.id)).toEqual(['new', 'old']);
  });

  it('updates a row in place rather than rebuilding it', () => {
    el.bouts = [bout()];
    const before = rows()[0];
    el.bouts = [bout({ scoreAfter: { A: 4, B: 2 } })];
    expect(rows()[0]).toBe(before);
    expect(before.querySelector('.side-a').textContent).toBe('4');
  });

  it('drops the row of a bout that is no longer given', () => {
    el.bouts = [bout({ id: 'a' }), bout({ id: 'b', createdAt: 2 })];
    el.bouts = [bout({ id: 'b', createdAt: 2 })];
    expect(rows().map(r => r.dataset.id)).toEqual(['b']);
  });

  it('asks to open an unfinished bout, never a finished one', () => {
    const opened = [];
    el.addEventListener('bout-open', e => opened.push(e.detail.id));
    el.bouts = [bout({ id: 'live' }), bout({ id: 'done', status: 'complete', createdAt: 2 })];
    for (const row of rows()) row.click();
    expect(opened).toEqual(['live']);
  });

  it('renders an imported label as text, never as markup', () => {
    el.bouts = [bout({ participants: { A: { label: '<img src=x onerror=alert(1)>' } } })];
    expect(rows()[0].querySelector('img')).toBeNull();
    expect(rows()[0].querySelector('.names').textContent).toContain('<img');
  });
});
