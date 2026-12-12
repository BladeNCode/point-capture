import { test, expect } from '@playwright/test';

const ROUTER = `document.querySelector('app-router')?.shadowRoot`;
const HOME = `${ROUTER}?.querySelector('home-page')?.shadowRoot`;
// The capture route hosts the shared <bout-capture> screen, one shadow root down.
const CAPTURE = `${ROUTER}?.querySelector('capture-page')?.shadowRoot?.querySelector('bout-capture')?.shadowRoot`;

// Above the Gestures mixin's 500ms LONG_PRESS_DELAY. page.locator().click()
// cannot drive these components — the mixin listens for pointer events.
const HOLD_MS = 700;

const waitForHome = page => page.waitForFunction(`!!${HOME}`);
const waitForCapture = page => page.waitForFunction(`!!${CAPTURE}?.querySelector('#tap-a')`);

async function startBout(page) {
  await page.evaluate(() => {
    const hp = document.querySelector('app-router').shadowRoot
      .querySelector('home-page').shadowRoot;
    hp.querySelector('#new-bout-btn').click();
    hp.querySelector('#start-btn').click();
  });
  await waitForCapture(page);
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

// Reads the append-only log straight out of IndexedDB, bypassing the store.
// The UI showing the right number proves the fold is right; only the raw log
// proves what was actually durable.
const readEventLog = page => page.evaluate(() => new Promise((resolve, reject) => {
  const req = indexedDB.open('Point Capture');
  req.onerror = () => reject(req.error);
  req.onsuccess = () => {
    const db = req.result;
    const all = db.transaction('events', 'readonly').objectStore('events').getAll();
    all.onerror = () => reject(all.error);
    all.onsuccess = () => { resolve(all.result); db.close(); };
  };
}));

test.describe('Data persistence', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await waitForHome(page);
  });

  test('app shell renders after reload', async ({ page }) => {
    await page.reload();
    await waitForHome(page);
    await expect(page.locator('app-router')).toBeAttached();
  });

  test('a bout created in one session is listed in the next', async ({ page }) => {
    await startBout(page);
    await page.goto('/');
    await waitForHome(page);

    const bouts = await page.evaluate(`${HOME}.querySelector('bout-list').shadowRoot.querySelectorAll('swipe-row[data-id]').length`);
    expect(bouts).toBeGreaterThan(0);
  });

  test('the score replays from the log after a reload', async ({ page }) => {
    await startBout(page);
    await holdToScore(page, '#tap-a');
    await page.waitForFunction(`${CAPTURE}.querySelector('#tap-a').getAttribute('score') === '1'`);
    await holdToScore(page, '#tap-a');
    await page.waitForFunction(`${CAPTURE}.querySelector('#tap-a').getAttribute('score') === '2'`);
    await holdToScore(page, '#tap-b');
    await page.waitForFunction(`${CAPTURE}.querySelector('#tap-b').getAttribute('score') === '1'`);

    await page.reload();
    await waitForCapture(page);
    await page.waitForTimeout(250);

    expect(await scoreOf(page, '#tap-a')).toBe('2');
    expect(await scoreOf(page, '#tap-b')).toBe('1');
  });

  // The log is append-only, and the whole of it is replayed on every boot.
  // A reload that dropped events would still render a plausible score, and a
  // reload that re-appended them would double it — so assert the stored
  // events directly, not just what the screen ends up showing.
  test('a reload neither loses nor re-appends events', async ({ page }) => {
    await startBout(page);
    await holdToScore(page, '#tap-a');
    await page.waitForFunction(`${CAPTURE}.querySelector('#tap-a').getAttribute('score') === '1'`);

    const before = await readEventLog(page);
    expect(before.length).toBeGreaterThan(0);

    await page.reload();
    await waitForCapture(page);
    await page.waitForTimeout(250);

    const after = await readEventLog(page);
    expect(after.map(e => e.id).sort()).toEqual(before.map(e => e.id).sort());
  });

  test('every stored event carries the fields a replay depends on', async ({ page }) => {
    await startBout(page);
    await holdToScore(page, '#tap-a');
    await page.waitForFunction(`${CAPTURE}.querySelector('#tap-a').getAttribute('score') === '1'`);

    const log = await readEventLog(page);
    for (const event of log) {
      expect(event.id, JSON.stringify(event)).toBeTruthy();
      expect(event.type, JSON.stringify(event)).toBeTruthy();
      expect(Number.isFinite(event.occurredAt), JSON.stringify(event)).toBe(true);
    }
  });

  // The rack carries counts as `cards="yellow,red,black"`. On a fresh bout
  // the picker opens on yellow (index 0), so applying without scrolling
  // issues the yellow.
  test('a card survives a reload', async ({ page }) => {
    await startBout(page);
    await page.evaluate(`${CAPTURE}.querySelector('#rack-a').shadowRoot.querySelector('#btn').click()`);
    await page.waitForTimeout(300);
    await page.evaluate(`${CAPTURE}.querySelector('#card-picker').shadowRoot.querySelector('#apply').click()`);
    await page.waitForTimeout(400);

    const issued = await page.evaluate(`${CAPTURE}.querySelector('#rack-a').getAttribute('cards')`);
    expect(issued).toMatch(/^1\b/);

    await page.reload();
    await waitForCapture(page);
    await page.waitForTimeout(250);

    expect(await page.evaluate(`${CAPTURE}.querySelector('#rack-a').getAttribute('cards')`)).toBe(issued);
  });

  // Not yet applicable, kept as the reminder the command asks for. The event
  // log is Socle's store, whose own schema handling is covered by its idb
  // tests; app/store/local-tags.js is the only app-owned schema and is still
  // at its first version, so there is no version bump to migrate across.
  // Write this the moment a second migration slot is added.
  test.skip('schema migration runs cleanly on version bump', async () => {
    // Seed the previous schema via page.evaluate, load the app so the
    // migration runs, then assert the new shape is present and the old rows
    // are intact.
  });
});
