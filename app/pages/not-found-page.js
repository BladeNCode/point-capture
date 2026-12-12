import { AppElement } from '../../_lib/core/app-element.js';
import { t } from '../../_lib/core/strings.js';
import { navigate } from '../../_lib/core/router/router.js';
import { escapeHtml } from '../shared/capture/format.js';

class NotFoundPage extends AppElement {
  template() {
    return `
      <style>
        main {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-4);
          padding: var(--space-6) var(--space-4);
          padding-block-start: calc(var(--space-6) + var(--safe-area-top, 0px));
          text-align: center;
        }
        h1 { font-size: var(--font-size-heading); margin: 0; }
        a {
          display: inline-flex;
          align-items: center;
          min-block-size: var(--touch-target);
          padding-inline: var(--space-4);
          color: var(--color-accent);
          font-weight: var(--font-weight-bold);
        }
      </style>
      <main>
        <h1>${escapeHtml(t('not-found.title'))}</h1>
        <a href="/" id="home-link">${escapeHtml(t('not-found.home'))}</a>
      </main>
    `;
  }

  subscribe() {
    // Through the router, so the deployed base path is respected — a bare
    // href="/" would leave a GitHub project page for the domain root.
    this.listen(this.shadowRoot.querySelector('#home-link'), 'click', e => {
      e.preventDefault();
      navigate('/');
    });
  }
}

customElements.define('not-found-page', NotFoundPage);
