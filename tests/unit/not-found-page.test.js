// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import '../../app/pages/not-found-page.js';

describe('not-found-page', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('says so, and offers a way back that goes through the router', () => {
    history.pushState(null, '', '/nowhere');
    const el = document.createElement('not-found-page');
    document.body.appendChild(el);

    expect(el.shadowRoot.querySelector('h1').textContent).toBe('Page not found');
    el.shadowRoot.querySelector('#home-link').click();
    expect(location.pathname).toBe('/');
  });
});
