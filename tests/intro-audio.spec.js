import { test, expect } from '@playwright/test';

function silentWav(seconds = 22) {
  const rate = 8000;
  const length = seconds * rate * 2;
  const buffer = Buffer.alloc(44 + length);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + length, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(length, 40);
  return buffer;
}

async function serveSong(page, seconds = 22) {
  await page.route('**/audio/intro.mp3', (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(seconds) }));
}

async function isPlaying(page) {
  return page.locator('#intro-audio').evaluate((audio) => !audio.paused);
}

async function begin(page, url = 'http://127.0.0.1:5173') {
  await page.goto(url);
  await page.getByRole('button', { name: /tap to begin/i }).click();
  await expect.poll(() => isPlaying(page)).toBe(true);
}

test('the cover tap starts the song, and it keeps playing on every screen', async ({ page }) => {
  await page.addInitScript(() => {
    window.playCalls = 0;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      window.playCalls += 1;
      return play.apply(this, args);
    };
  });
  await serveSong(page);
  await page.goto('http://127.0.0.1:5173');
  await expect(page.locator('#intro-audio')).toHaveCount(1);
  await expect(page.locator('.music-player, .music-toggle, input[type="file"]')).toHaveCount(0);
  expect(await page.evaluate(() => window.playCalls)).toBe(0);
  expect(await isPlaying(page)).toBe(false);
  await page.getByRole('button', { name: /tap to begin/i }).click();
  await expect.poll(() => page.evaluate(() => window.playCalls)).toBe(1);
  await expect.poll(() => isPlaying(page)).toBe(true);
  await page.getByRole('button', { name: /^Open the envelope/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Will you be my girlfriend?');
  expect(await isPlaying(page)).toBe(true);
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  expect(await isPlaying(page)).toBe(true);
  await page.getByRole('button', { name: 'Back to the question' }).click();
  await page.getByRole('button', { name: 'Back to the envelope' }).click();
  expect(await isPlaying(page)).toBe(true);
});

test('loops the first 20 seconds for as long as she stays on the page', async ({ page }) => {
  test.setTimeout(40000);
  await serveSong(page);
  await begin(page);
  await page.evaluate(() => {
    window.lastAudioTime = 0;
    document.querySelector('#intro-audio').addEventListener('timeupdate', (event) => {
      window.lastAudioTime = Math.max(window.lastAudioTime, event.target.currentTime);
    });
  });
  await expect.poll(() => page.evaluate(() => window.lastAudioTime), { timeout: 23000 }).toBeGreaterThan(19);
  expect(await page.evaluate(() => window.lastAudioTime)).toBeLessThanOrEqual(20.3);
  await expect.poll(() => page.locator('#intro-audio').evaluate((audio) => audio.currentTime), { timeout: 6000 }).toBeLessThan(10);
  expect(await isPlaying(page)).toBe(true);
  await expect.poll(() => page.locator('#intro-audio').evaluate((audio) => audio.currentTime), { timeout: 9000 }).toBeGreaterThan(2);
  expect(await isPlaying(page)).toBe(true);
});

test('a missing audio file leaves the page silent and intact', async ({ page }) => {
  await page.route('**/audio/intro.mp3', (route) => route.fulfill({ status: 404, body: 'missing' }));
  await page.goto('http://127.0.0.1:5173');
  await expect(page.locator('#intro-audio')).toHaveCount(0);
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await page.getByRole('button', { name: /tap to begin/i }).click();
  await page.getByRole('button', { name: /^Open the envelope/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Will you be my girlfriend?');
  await expect(page.locator('#intro-audio')).toHaveCount(0);
});

test('the production build plays the song with no visible player', async ({ page }) => {
  await serveSong(page);
  await begin(page, '/');
  await expect(page.locator('.music-player, input[type="file"]')).toHaveCount(0);
  await page.getByRole('button', { name: /^Open the envelope/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Will you be my girlfriend?');
  expect(await isPlaying(page)).toBe(true);
});
