// One test per recorder check in CHECKS.md.
import { test, expect } from '@playwright/test';

// Headless browsers have no screen to share, so replace the screen picker with
// a synthetic moving video. Everything after that is the real code path.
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

test('1. Record captures screen, camera and mic together', async ({ page }) => {
  await recordFor(page, 500);
  const tracks = await page.evaluate(() => window.__tracks);
  expect(tracks.screen).toContain('video');
  expect(tracks.camera).toEqual(expect.arrayContaining(['video', 'audio']));
  await expect(page.locator('#stop')).toBeEnabled();
  // A recording indicator with a running timer is always visible while recording.
  await expect(page.locator('#rec-label')).toHaveText('Recording');
  await expect(page.locator('#timer')).not.toHaveText('0:00', { timeout: 3000 });
  // No live screen preview, which would record itself over and over.
  await expect(page.locator('#stage-live')).toContainText('being recorded');
  await expect(page.locator('video:visible')).toHaveCount(1); // only the camera
});

test('2. Stop gives a playable recording', async ({ page }) => {
  await recordFor(page, 2500);
  await stopAndWait(page);
  await expect(page.locator('#playback')).toBeVisible();
  const duration = await page.$eval('#screen-video', (v) => v.duration);
  expect(Number.isFinite(duration)).toBe(true);
  expect(duration).toBeGreaterThan(1);
  await page.$eval('#screen-video', (v) => v.play());
  await page.waitForTimeout(500);
  expect(await page.$eval('#screen-video', (v) => !v.paused && v.currentTime > 0)).toBe(true);
});

test('3. Camera and screen stay in sync', async ({ page }) => {
  await recordFor(page, 3000);
  await stopAndWait(page);
  await page.$eval('#screen-video', (v) => { v.currentTime = 2; });
  await page.waitForFunction(() => {
    const main = document.getElementById('screen-video');
    const cam = document.getElementById('camera-video');
    return !main.seeking && !cam.seeking && Math.abs(main.currentTime - 2) < 0.1;
  });
  const gap = await page.evaluate(
    () => Math.abs(document.getElementById('screen-video').currentTime - document.getElementById('camera-video').currentTime),
  );
  expect(gap).toBeLessThan(0.3);
});

test('4. The cheat log can plug in', async ({ page }) => {
  await page.evaluate(() => {
    window.__heard = [];
    addEventListener('recording:started', (e) => window.__heard.push(['started', e.detail]));
    addEventListener('recording:stopped', (e) => window.__heard.push(['stopped', e.detail]));
  });
  await recordFor(page, 2500);
  expect(await page.evaluate(() => window.proctor.recording)).toBe(true);
  await stopAndWait(page);

  const heard = await page.evaluate(() => window.__heard);
  expect(heard.map((h) => h[0])).toEqual(['started', 'stopped']);
  expect(typeof heard[0][1].startedAt).toBe('number');
  expect(heard[1][1].durationMs).toBeGreaterThan(2000);

  await page.evaluate(() => window.proctor.seekTo(1.5));
  await page.waitForFunction(() => !document.getElementById('screen-video').seeking);
  const t = await page.$eval('#screen-video', (v) => v.currentTime);
  expect(Math.abs(t - 1.5)).toBeLessThan(0.1);
});

test("5. Ending the share from the browser's bar is handled", async ({ page }) => {
  await recordFor(page, 1500);
  // Simulates the student pressing the browser's own "Stop sharing" button.
  await page.evaluate(() => window.__fakeScreen.getVideoTracks()[0].dispatchEvent(new Event('ended')));
  await expect(page.locator('#status')).toContainText('Stopped', { timeout: 15_000 });
  await expect(page.locator('#playback')).toBeVisible();
});

test('6. One recording per page, and the cheat log is started and stopped', async ({ page }) => {
  await page.evaluate(() => {
    window.__calls = [];
    window.cheatLog = { start: () => window.__calls.push('start'), stop: () => window.__calls.push('stop') };
  });
  await recordFor(page, 1500);
  await stopAndWait(page);
  expect(await page.evaluate(() => window.__calls)).toEqual(['start', 'stop']);
  await expect(page.locator('#record')).toBeDisabled();
  await expect(page.locator('#status')).toContainText('Refresh the page');
});

test('7. The page asks for camera and mic as it opens, and Record waits for them', async ({ page }) => {
  // Fresh page whose camera request is held until we release it.
  await page.addInitScript(() => {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.__asked = 0;
    navigator.mediaDevices.getUserMedia = (c) => {
      window.__asked++;
      return new Promise((res) => { window.__allow = () => res(real(c)); });
    };
  });
  await page.reload();
  await page.waitForFunction(() => window.__asked === 1);
  await expect(page.locator('#record')).toBeDisabled();
  await page.evaluate(() => window.__allow());
  await expect(page.locator('#record')).toBeEnabled();
  await expect(page.locator('#check-camera')).toHaveAttribute('data-ok', 'true');
  await expect(page.locator('#check-mic')).toHaveAttribute('data-ok', 'true');
  await expect(page.locator('#camera-preview')).toHaveJSProperty('paused', false);
  await expect(page.locator('#camera-video')).toBeHidden(); // playback box stays hidden until Stop
});

test('8. If camera or mic is blocked, the coder is told how to fix it and cannot record', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError'));
  });
  await page.reload();
  await expect(page.locator('#status')).toContainText('blocked');
  await expect(page.locator('#status')).toContainText('allow both');
  await expect(page.locator('#check-camera')).toHaveAttribute('data-ok', 'false');
  await page.waitForTimeout(500);
  await expect(page.locator('#record')).toBeDisabled();
});

test('9. The home address serves the page', async ({ request }) => {
  for (const path of ['/', '/index.html']) {
    const res = await request.get(path);
    expect(res.status()).toBe(200);
    expect(await res.text()).toContain('CodeWitness');
  }
  expect((await request.get('/src/app.js')).status()).toBe(200);
  expect((await request.get('/no-such-file')).status()).toBe(404);
});
