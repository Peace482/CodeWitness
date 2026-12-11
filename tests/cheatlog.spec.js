// One test per cheat log check in SPEC.md.
import { test, expect } from '@playwright/test';

const SNIPPET = 'confidential-snippet-25ch'; // 25 characters, must never appear in the log

// Same fake screen as recorder.spec.js, plus two helpers that simulate a paste
// and a tab switch on the page.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 360 });
      const ctx = canvas.getContext('2d');
      let n = 0;
      setInterval(() => {
        ctx.fillStyle = `hsl(${(n += 7) % 360} 60% 50%)`;
        ctx.fillRect(0, 0, 640, 360);
        ctx.fillStyle = '#fff';
        ctx.font = '40px sans-serif';
        ctx.fillText(`fake screen ${n}`, 40, 180);
      }, 33);
      const stream = canvas.captureStream(30);
      window.__fakeScreen = stream;
      return stream;
    };

    window.__paste = (text) => {
      const data = new DataTransfer();
      data.setData('text/plain', text);
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
    };

    window.__setVisibility = (state) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
      document.dispatchEvent(new Event('visibilitychange'));
    };

    // Simulates the window gaining or losing focus (like a click into a window beside the page).
    window.__setFocus = (hasFocus) => {
      Object.defineProperty(document, 'hasFocus', { configurable: true, value: () => hasFocus });
      window.dispatchEvent(new Event(hasFocus ? 'focus' : 'blur'));
    };
  });
  await page.goto('/');
});

async function recordFor(page, ms) {
  await expect(page.locator('#record')).toBeEnabled();
  await page.click('#record');
  await expect(page.locator('#status')).toHaveText('Recording');
  await page.waitForTimeout(ms);
}

async function stopAndWait(page) {
  await page.click('#stop');
  await expect(page.locator('#status')).toContainText('Stopped', { timeout: 15_000 });
}

// Same m:ss format as the timeline (seconds floored, minutes not capped).
function mmss(ms) {
  const sec = Math.floor(ms / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

test('1. Pasting 25 characters adds one paste event, and the text is not kept', async ({ page }) => {
  await page.evaluate(() => window.cheatLog.start());
  await page.evaluate((text) => window.__paste(text), SNIPPET);
  const events = await page.evaluate(() => window.cheatLog.getEvents());
  expect(events).toHaveLength(1);
  expect(events[0]).toEqual({ type: 'paste', timeMs: expect.any(Number), chars: 25 });
  const dump = JSON.stringify(events);
  expect(dump).not.toContain(SNIPPET);
  expect(dump).not.toContain('confidential');
});

test('2. Hiding and showing the page adds one away event with the right times', async ({ page }) => {
  const marks = await page.evaluate(async () => {
    window.cheatLog.start();
    const startAt = performance.now();
    await new Promise((r) => setTimeout(r, 200));
    const hideAt = performance.now();
    window.__setVisibility('hidden');
    await new Promise((r) => setTimeout(r, 300));
    window.__setVisibility('visible');
    const showAt = performance.now();
    return { startAt, hideAt, showAt };
  });
  const events = await page.evaluate(() => window.cheatLog.getEvents());
  expect(events).toHaveLength(1);
  const away = events[0];
  expect(away.type).toBe('away');
  expect(Math.abs(away.timeMs - (marks.hideAt - marks.startAt))).toBeLessThanOrEqual(25);
  expect(Math.abs(away.endMs - (marks.showAt - marks.startAt))).toBeLessThanOrEqual(25);
  expect(away.durationMs).toBe(away.endMs - away.timeMs);
  expect(away.durationMs).toBeGreaterThanOrEqual(280);
  expect(away.durationMs).toBeLessThanOrEqual(600);
});

test('3. Nothing is logged before start() or after stop()', async ({ page }) => {
  // Before start(): a paste and a tab switch are ignored.
  await page.evaluate((text) => { window.__paste(text); window.__setVisibility('hidden'); window.__setVisibility('visible'); }, SNIPPET);
  expect(await page.evaluate(() => window.cheatLog.getEvents())).toEqual([]);

  // During: one paste is logged.
  await page.evaluate(() => window.cheatLog.start());
  await page.evaluate((text) => window.__paste(text), SNIPPET);
  await page.evaluate(() => window.cheatLog.stop());

  // After stop(): a paste and a tab switch are ignored.
  await page.evaluate((text) => { window.__paste(text); window.__setVisibility('hidden'); window.__setVisibility('visible'); }, SNIPPET);
  const events = await page.evaluate(() => window.cheatLog.getEvents());
  expect(events.map((e) => e.type)).toEqual(['paste']);
});

test('4. Calling start() again, during or after a recording, changes nothing', async ({ page }) => {
  await page.evaluate(() => window.cheatLog.start());
  await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
  await page.evaluate(() => window.cheatLog.start()); // during: must not reset time zero
  await page.evaluate((text) => window.__paste(text), SNIPPET);
  const during = await page.evaluate(() => window.cheatLog.getEvents());
  expect(during).toHaveLength(1);
  expect(during[0].timeMs).toBeGreaterThanOrEqual(280);

  await page.evaluate(() => window.cheatLog.stop());
  await page.evaluate(() => window.cheatLog.start()); // after: must do nothing
  await page.evaluate((text) => window.__paste(text), SNIPPET);
  await page.evaluate(() => { window.__setVisibility('hidden'); window.__setVisibility('visible'); });
  expect(await page.evaluate(() => window.cheatLog.getEvents())).toEqual(during);
});

test('5. The timeline shows every event in order, and clicking one seeks the video', async ({ page }) => {
  await recordFor(page, 1500);
  await page.evaluate((text) => window.__paste(text), SNIPPET);
  await page.evaluate(() => window.__setVisibility('hidden'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.__setVisibility('visible'));
  await stopAndWait(page);

  const events = await page.evaluate(() => window.cheatLog.getEvents());
  expect(events.map((e) => e.type)).toEqual(['paste', 'away']);
  const [paste, away] = events;
  // Time away as shown: end seconds (rounded down) minus start seconds (rounded down), same as the timeline.
  const awaySecs = Math.floor(away.endMs / 1000) - Math.floor(away.timeMs / 1000);

  // Summary and note above the track.
  await expect(page.locator('#timeline .cw-tl-summary')).toHaveText(`1 paste, 1 time away (${awaySecs} s)`);
  await expect(page.locator('#timeline .cw-tl-note')).toHaveText('Browser signals, not proof of AI use.');

  // The list below the track: every event, in time order, with its detail.
  const rows = page.locator('#timeline ol.cw-tl-list li button');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveText(`Paste at ${mmss(paste.timeMs)}, 25 chars`);
  await expect(rows.nth(1)).toHaveText(
    `Away from ${mmss(away.timeMs)} to ${mmss(away.endMs)} (${awaySecs} s away)`,
  );

  // The track: a pin for the paste and a bar for the away event, pin first.
  const pin = page.locator('#timeline button.cw-tl-pin');
  const bar = page.locator('#timeline button.cw-tl-bar');
  await expect(pin).toHaveText('25 chars');
  await expect(bar).toHaveText(`${awaySecs} s`);
  expect((await pin.boundingBox()).x).toBeLessThan((await bar.boundingBox()).x);

  // Clicks call proctor.seekTo with the start time in seconds (the real seekTo still runs).
  await page.evaluate(() => {
    window.__seeks = [];
    const real = window.proctor.seekTo.bind(window.proctor);
    window.proctor.seekTo = (s) => { window.__seeks.push(s); real(s); };
  });
  await pin.click();
  await bar.click();
  await rows.nth(1).click();
  expect(await page.evaluate(() => window.__seeks)).toEqual([
    paste.timeMs / 1000,
    away.timeMs / 1000,
    away.timeMs / 1000,
  ]);

  // The video moved to the away event's start.
  await page.waitForFunction(() => !document.getElementById('screen-video').seeking);
  const t = await page.$eval('#screen-video', (v) => v.currentTime);
  expect(Math.abs(t - away.timeMs / 1000)).toBeLessThan(0.1);
});

// Extra check, not one of the five in SPEC.md: a crowded track must not draw the "+N" button over a pin label or a bar.
test('Extra. The "+N" button never overlaps a pin label or a bar', async ({ page }) => {
  await page.evaluate(() => {
    const events = [{ type: 'away', timeMs: 10000, endMs: 14000, durationMs: 4000 }];
    for (let i = 0; i < 10; i++) events.push({ type: 'paste', timeMs: 30000 + i * 300, chars: 22 });
    window.cheatLog.getEvents = () => events.map((e) => ({ ...e }));
    window.dispatchEvent(new CustomEvent('recording:stopped', { detail: { durationMs: 90000 } }));
  });
  await expect(page.locator('#timeline button.cw-tl-more')).toHaveCount(1);

  const boxes = await page.evaluate(() => {
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { l: r.left, r: r.right, t: r.top, b: r.bottom };
    };
    return {
      more: box(document.querySelector('#timeline .cw-tl-more')),
      others: [
        ...[...document.querySelectorAll('#timeline .cw-tl-pin .cw-tl-label')].map(box),
        ...[...document.querySelectorAll('#timeline .cw-tl-bar')].map(box),
      ],
    };
  });
  const overlaps = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  expect(boxes.others.length).toBeGreaterThan(0);
  for (const other of boxes.others) expect(overlaps(boxes.more, other)).toBe(false);
});

test('6. Clicking into a window beside the page shows up as time away', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    window.__setFocus(true);

    // Before start(): blur and focus are ignored.
    window.__setFocus(false);
    window.__setFocus(true);
    const before = window.cheatLog.getEvents();

    window.cheatLog.start();
    const t0 = performance.now();

    // An element losing focus inside the page, while the window keeps focus, is not away.
    document.body.dispatchEvent(new FocusEvent('blur'));
    const afterElementBlur = window.cheatLog.getEvents();

    // A window beside the page takes focus: one away event.
    await wait(200);
    window.__setFocus(false);
    const blur1 = performance.now();
    await wait(300);
    window.__setFocus(true);
    const focus1 = performance.now();
    const afterFirst = window.cheatLog.getEvents();

    // Unfocused and then also hidden: still one event, from the first signal to the last.
    await wait(100);
    window.__setFocus(false);
    const blur2 = performance.now();
    await wait(100);
    window.__setVisibility('hidden');
    await wait(100);
    window.__setVisibility('visible');
    await wait(100);
    window.__setFocus(true);
    const focus2 = performance.now();
    const afterSecond = window.cheatLog.getEvents();

    // Stop while unfocused: the event ends at the stop time, and later signals log nothing.
    await wait(100);
    window.__setFocus(false);
    const blur3 = performance.now();
    await wait(150);
    window.cheatLog.stop();
    const stop = performance.now();
    const atStop = window.cheatLog.getEvents();
    window.__setFocus(true);
    window.__setFocus(false);
    window.__setFocus(true);
    const afterStop = window.cheatLog.getEvents();

    return { t0, before, afterElementBlur, afterFirst, afterSecond, atStop, afterStop, blur1, focus1, blur2, focus2, blur3, stop };
  });

  expect(r.before).toEqual([]);
  expect(r.afterElementBlur).toEqual([]);

  expect(r.afterFirst).toHaveLength(1);
  const [first] = r.afterFirst;
  expect(first.type).toBe('away');
  expect(Math.abs(first.timeMs - (r.blur1 - r.t0))).toBeLessThanOrEqual(25);
  expect(Math.abs(first.endMs - (r.focus1 - r.t0))).toBeLessThanOrEqual(25);
  expect(first.durationMs).toBe(first.endMs - first.timeMs);
  expect(first.durationMs).toBeGreaterThanOrEqual(280);
  expect(first.durationMs).toBeLessThanOrEqual(600);

  expect(r.afterSecond).toHaveLength(2);
  const second = r.afterSecond[1];
  expect(Math.abs(second.timeMs - (r.blur2 - r.t0))).toBeLessThanOrEqual(25);
  expect(Math.abs(second.endMs - (r.focus2 - r.t0))).toBeLessThanOrEqual(25);

  expect(r.atStop).toHaveLength(3);
  const third = r.atStop[2];
  expect(Math.abs(third.timeMs - (r.blur3 - r.t0))).toBeLessThanOrEqual(25);
  expect(Math.abs(third.endMs - (r.stop - r.t0))).toBeLessThanOrEqual(25);
  expect(r.afterStop).toEqual(r.atStop);
});

// Extra check, not one of the six in SPEC.md: the window is unfocused when start() runs
// (for example the screen picker or sharing notification holds focus after Record).
test('Extra. Starting while the window is unfocused logs one away from time zero to the return', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const r = await page.evaluate(async () => {
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    window.__setFocus(false); // unfocused before start()
    window.cheatLog.start();
    const t0 = performance.now();
    const afterStart = window.cheatLog.getEvents();

    // Hidden and shown again while still unfocused: still the same open away.
    window.__setVisibility('hidden');
    await wait(100);
    window.__setVisibility('visible');
    const afterShow = window.cheatLog.getEvents();

    await wait(200);
    window.__setFocus(true); // the page gets focus back: one event from time zero
    const focus = performance.now();
    const afterReturn = window.cheatLog.getEvents();

    // The logger is not stuck: a later normal blur and focus is logged as its own event.
    await wait(100);
    window.__setFocus(false);
    const blur = performance.now();
    await wait(300);
    window.__setFocus(true);
    const focus2 = performance.now();
    return { t0, afterStart, afterShow, afterReturn, focus, later: window.cheatLog.getEvents(), blur, focus2 };
  });

  expect(r.afterStart).toEqual([]);
  expect(r.afterShow).toEqual([]);
  expect(r.afterReturn).toHaveLength(1);
  const [first] = r.afterReturn;
  expect(first.type).toBe('away');
  expect(first.timeMs).toBe(0);
  expect(Math.abs(first.endMs - (r.focus - r.t0))).toBeLessThanOrEqual(25);
  expect(first.durationMs).toBe(first.endMs - first.timeMs);

  expect(r.later).toHaveLength(2);
  const second = r.later[1];
  expect(Math.abs(second.timeMs - (r.blur - r.t0))).toBeLessThanOrEqual(25);
  expect(Math.abs(second.endMs - (r.focus2 - r.t0))).toBeLessThanOrEqual(25);
  expect(errors).toEqual([]);
});

// Extra check, not one of the six in SPEC.md: the page is hidden when start() runs.
test('Extra. Starting while the page is hidden logs one away from time zero until it is shown and focused', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const r = await page.evaluate(async () => {
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    window.__setFocus(true);
    window.__setVisibility('hidden'); // hidden before start()
    window.cheatLog.start();
    const t0 = performance.now();
    const afterStart = window.cheatLog.getEvents();

    await wait(200);
    window.__setVisibility('visible'); // shown, but focus is still with the page: away ends
    const shown = performance.now();
    return { t0, afterStart, shown, events: window.cheatLog.getEvents() };
  });

  expect(r.afterStart).toEqual([]);
  expect(r.events).toHaveLength(1);
  const [away] = r.events;
  expect(away.type).toBe('away');
  expect(away.timeMs).toBe(0);
  expect(Math.abs(away.endMs - (r.shown - r.t0))).toBeLessThanOrEqual(25);
  expect(away.durationMs).toBe(away.endMs - away.timeMs);
  expect(errors).toEqual([]);
});

// Extra check, not one of the six in SPEC.md: stopping while the window is unfocused since start().
test('Extra. Stopping while the page was unfocused at start() logs one away from time zero to the stop', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const r = await page.evaluate(async () => {
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    window.__setFocus(false);
    window.cheatLog.start();
    const t0 = performance.now();
    await wait(150);
    window.cheatLog.stop();
    const stop = performance.now();
    const atStop = window.cheatLog.getEvents();
    window.__setFocus(true); // later signals log nothing
    return { t0, stop, atStop, afterStop: window.cheatLog.getEvents() };
  });

  expect(r.atStop).toHaveLength(1);
  const [away] = r.atStop;
  expect(away.type).toBe('away');
  expect(away.timeMs).toBe(0);
  expect(Math.abs(away.endMs - (r.stop - r.t0))).toBeLessThanOrEqual(25);
  expect(away.durationMs).toBe(away.endMs - away.timeMs);
  expect(r.afterStop).toEqual(r.atStop);
  expect(errors).toEqual([]);
});
