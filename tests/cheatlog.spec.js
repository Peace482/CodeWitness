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

// Extra check, not one of the numbered checks: on a crowded track, away bars are never hidden in "+N".
test('Extra. Away bars are never hidden in "+N" on a crowded track', async ({ page }) => {
  await page.evaluate(() => {
    const events = [
      { type: 'away', timeMs: 30950, endMs: 31450, durationMs: 500 },
      { type: 'away', timeMs: 31550, endMs: 37000, durationMs: 5450 },
    ];
    for (let i = 0; i < 10; i++) events.push({ type: 'paste', timeMs: 30000 + i * 300, chars: 22 });
    window.cheatLog.getEvents = () => events.map((e) => ({ ...e }));
    window.dispatchEvent(new CustomEvent('recording:stopped', { detail: { durationMs: 90000 } }));
  });

  // Both away bars are separate track buttons.
  const bars = page.locator('#timeline button.cw-tl-bar');
  await expect(bars).toHaveCount(2);
  await expect(bars.nth(0)).toHaveText('1 s');
  await expect(bars.nth(1)).toHaveText('6 s');

  // The "+N" button groups only the pastes that did not fit (10 pastes, 3 on pin lanes).
  const more = page.locator('#timeline button.cw-tl-more');
  await expect(more).toHaveCount(1);
  await expect(more).toHaveText('+7');
  const moreLabel = await more.getAttribute('aria-label');
  expect(moreLabel).toContain('Paste at');
  expect(moreLabel).not.toContain('Away');

  // Nothing overlaps: pin labels, bars and the "+N" button.
  const boxes = await page.evaluate(() => {
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { l: r.left, r: r.right, t: r.top, b: r.bottom };
    };
    return [
      ...[...document.querySelectorAll('#timeline .cw-tl-pin .cw-tl-label')].map(box),
      ...[...document.querySelectorAll('#timeline .cw-tl-bar')].map(box),
      box(document.querySelector('#timeline .cw-tl-more')),
    ];
  });
  const overlaps = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      expect(overlaps(boxes[i], boxes[j]), `box ${i} overlaps box ${j}`).toBe(false);
    }
  }
});
