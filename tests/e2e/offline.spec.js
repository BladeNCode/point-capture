import { test, expect } from '@playwright/test';

const ROUTER = `document.querySelector('app-router')?.shadowRoot`;
// The capture route hosts the shared <bout-capture> screen, one shadow root down.
const CAPTURE = `${ROUTER}?.querySelector('capture-page')?.shadowRoot?.querySelector('bout-capture')?.shadowRoot`;

// Above the Gestures mixin's 500ms LONG_PRESS_DELAY. The hold is the real
// referee gesture — a plain click only halts the clock — and page.mouse is
// the only way to produce the pointer sequence the mixin listens for.
const HOLD_MS = 700;

const waitForHome = page => page.waitForFunction(`!!${ROUTER}?.querySelector('home-page')?.shadowRoot`);

async function loadAndCache(page) {
  await page.goto('/');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await waitForHome(page);
}

async function startBout(page) {
  await page.evaluate(() => {
    const hp = document.querySelector('app-router').shadowRoot
      .querySelector('home-page').shadowRoot;
    hp.querySelector('#new-bout-btn').click();
    hp.querySelector('#start-btn').click();
  });
  await page.waitForFunction(`!!${CAPTURE}?.querySelector('#tap-a')`);
  await page.waitForTimeout(250);
}

async function holdToScore(page, target) {
  const box = await page.evaluate(`${CAPTURE}.querySelector('${target}').getBoundingClientRect().toJSON()`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(HOLD_MS);
  await page.mouse.up();
}

const scoreOf = (page, target) =>
  page.evaluate(`${CAPTURE}.querySelector('${target}').getAttribute('score')`);

// Non-vacuity guard. Every test below would pass identically if setOffline()
// silently did nothing, so prove the network is really down before relying
// on it.
//
// The probe asserts on status, not on a rejection: sw.js answers a failed
// network fetch with a synthesised 503 rather than letting it throw, so
// fetch() resolves either way. A 503 for a URL that was never cached is the
// service worker reporting that it went to the network and the network was
// gone — which is precisely the condition under test.
async function assertReallyOffline(page) {
  const status = await page.evaluate(async () => {
    const res = await fetch(`/never-cached-${Date.now()}.json`, { cache: 'no-store' });
    return res.status;
  });
  expect(status, 'expected a 503 from the SW offline fallback, so the network is genuinely down').toBe(503);
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
}

test.describe('Offline behaviour', () => {
  test('app loads from cache when offline after first visit', async ({ page, context }) => {
    await loadAndCache(page);

    await context.setOffline(true);
    await assertReallyOffline(page);
    await page.reload();

    await waitForHome(page);
    await expect(page.locator('app-router')).toBeAttached();
  });

  // The core claim of the app: a referee at the side of a piste, in a hall
  // with no usable signal, can score a whole bout. Every write goes to the
  // local event log, so none of this should touch the network at all — but
  // nothing proved that until this test, and a stray fetch on the write path
  // would only ever show up offline.
  test('a bout can be scored with no network at all', async ({ page, context }) => {
    await loadAndCache(page);
    await context.setOffline(true);
    await assertReallyOffline(page);

    await startBout(page);
    await holdToScore(page, '#tap-a');
    await page.waitForFunction(`${CAPTURE}.querySelector('#tap-a').getAttribute('score') === '1'`);

    await holdToScore(page, '#tap-a');
    await holdToScore(page, '#tap-b');
    await page.waitForFunction(`${CAPTURE}.querySelector('#tap-b').getAttribute('score') === '1'`);

    expect(await scoreOf(page, '#tap-a')).toBe('2');
    expect(await scoreOf(page, '#tap-b')).toBe('1');
  });

  // Written offline, read back offline, with the page torn down in between:
  // this is the only arrangement that exercises IDB write -> reload -> full
  // replay without the network ever being available to paper over a gap.
  test('touches scored offline survive a reload that is also offline', async ({ page, context }) => {
    await loadAndCache(page);
    await context.setOffline(true);
    await assertReallyOffline(page);

    await startBout(page);
    await holdToScore(page, '#tap-a');
    await page.waitForFunction(`${CAPTURE}.querySelector('#tap-a').getAttribute('score') === '1'`);
    const url = page.url();

    await page.reload();
    await page.waitForFunction(`!!${CAPTURE}?.querySelector('#tap-a')`);

    expect(page.url()).toBe(url);
    expect(await scoreOf(page, '#tap-a')).toBe('1');
  });

  test('a bout scored offline is still there once the network returns', async ({ page, context }) => {
    await loadAndCache(page);
    await context.setOffline(true);
    await assertReallyOffline(page);

    await startBout(page);
    await holdToScore(page, '#tap-b');
    await page.waitForFunction(`${CAPTURE}.querySelector('#tap-b').getAttribute('score') === '1'`);

    await context.setOffline(false);
    await page.reload();
    await page.waitForFunction(`!!${CAPTURE}?.querySelector('#tap-b')`);

    expect(await scoreOf(page, '#tap-b')).toBe('1');
  });
});
