import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function begin(page) {
  await page.goto('/');
  await page.getByRole('button', { name: /tap to begin/i }).click();
}

async function openNote(page) {
  await begin(page);
  await page.getByRole('button', { name: 'Open the envelope — for you, obviously.', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Will you be my girlfriend?');
}

async function expectNoOverflow(page) {
  const overflow = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return [...document.querySelectorAll('main *, header *, footer *, .cover *')]
      .filter((element) => !element.closest('svg') && !element.closest('[aria-hidden="true"]'))
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && (rect.left < -1 || rect.right > width + 1);
      })
      .map((element) => element.className || element.tagName);
  });
  expect(overflow).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test('the cover waits for one tap before revealing the note', async ({ page }) => {
  await page.goto('/');
  const cover = page.getByRole('button', { name: /tap to begin/i });
  const nameField = page.getByLabel('Your name');
  await expect(nameField).toBeFocused();
  await expect(page.getByText('Turn your sound up. This one comes with a song.')).toBeVisible();
  expect(await page.locator('#intro-audio').evaluate((audio) => audio.paused)).toBe(true);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await nameField.press('Enter');
  await expect(page.getByRole('button', { name: 'Open the envelope — for you, obviously.', exact: true })).toBeFocused();
  await expect(cover).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Skip to the note' })).not.toHaveAttribute('inert');
  expect(await page.locator('#intro-audio').evaluate((audio) => audio.paused)).toBe(false);
});

test('opens the animated envelope and focuses the invitation', async ({ page }) => {
  await begin(page);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('question');
  await page.getByRole('button', { name: 'Open the envelope — for you, obviously.', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Will you be my girlfriend?');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.getByRole('radio')).toHaveCount(0);
});

test('accepting the proposal shows the promise', async ({ page }) => {
  await openNote(page);
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Well, you justmade my day.');
  await expect(page.getByText('I promise to treat you right and not break your heart.', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.getByText("IT'S A DATE")).toHaveCount(0);
});

test('declining stays still with reduced motion and can be restarted', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openNote(page);
  const decline = page.getByRole('button', { name: 'NO', exact: true });
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
  await decline.scrollIntoViewIfNeeded();
  const before = await decline.boundingBox();
  await decline.hover();
  expect(await decline.boundingBox()).toEqual(before);
  await decline.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("That's completelyokay.");
  await expect(page.locator('.confetti-piece')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to the note' }).click();
  await expect(page.getByRole('button', { name: 'Open the envelope — for you, obviously.', exact: true })).toBeFocused();
});

test('respects reduced motion and allows motion to be stopped mid-open', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await begin(page);
  await expect(page.getByRole('button', { name: /Motion (on|off)/ })).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.getByRole('button', { name: 'Open the envelope — for you, obviously.', exact: true }).click();
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await expect(page.locator('.confetti-piece')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('link', { name: /return to the envelope/ }).click();
  await page.getByRole('button', { name: 'Open the envelope — for you, obviously.', exact: true }).click();
  await page.getByRole('button', { name: /Motion (on|off)/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Will you be my girlfriend?');
  expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
});

test('supports keyboard opening, acceptance and returning', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByLabel('Your name')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Open the envelope — for you, obviously.', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'YES', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('I promise to treat you right and not break your heart.')).toBeVisible();
  await page.getByRole('button', { name: 'Back to the question' }).click();
  await expect(page.getByRole('radio')).toHaveCount(0);
});

test('shows finite celebration and removes it when returning', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openNote(page);
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await expect(page.locator('.confetti-piece')).toHaveCount(44);
  await expect(page.locator('.confetti-piece')).toHaveCount(0, { timeout: 6000 });
  await page.getByRole('button', { name: 'Back to the question' }).click();
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await page.getByRole('button', { name: 'Back to the question' }).click();
  await expect(page.locator('.confetti-piece')).toHaveCount(0);
});

test('does not make third-party requests or report browser errors', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = [];
  const external = [];
  const reported = [];
  await page.route('**/api/answer', (route) => {
    reported.push(route.request().postDataJSON().answer);
    return route.fulfill({ status: 204 });
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', (request) => { if (!request.url().startsWith('http://127.0.0.1:4173/')) external.push(request.url()); });
  await openNote(page);
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await page.getByRole('button', { name: 'Back to the question' }).click();
  await page.getByRole('button', { name: 'NO', exact: true }).click();
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
  expect(reported).toEqual(['yes', 'no']);
});

for (const width of [320, 340, 360, 375, 390, 414, 430, 600, 820, 1040, 1440]) {
  test(`all screens fit a ${width}px viewport`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expectNoOverflow(page);
    await page.getByRole('button', { name: /tap to begin/i }).click();
    await page.getByRole('button', { name: 'Open the envelope — for you, obviously.', exact: true }).click();
    await expectNoOverflow(page);
    for (const button of await page.getByRole('button').all()) {
      const box = await button.boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    await page.getByRole('button', { name: 'YES', exact: true }).click();
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Back to the question' }).click();
    await page.getByRole('button', { name: 'NO', exact: true }).click();
    await expectNoOverflow(page);
  });
}

test('the text link opens the note too', async ({ page }) => {
  await begin(page);
  await page.getByRole('button', { name: 'Open your note', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Will you be my girlfriend?');
});

test('an explicit motion choice overrides the system default consistently', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await begin(page);
  await page.getByRole('button', { name: 'Motion off' }).click();
  await expect(page.getByRole('button', { name: 'Motion on' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Open the envelope — for you, obviously.' }).click();
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await expect(page.locator('.confetti-piece')).toHaveCount(44);
  expect(await page.locator('.confetti-piece').first().evaluate((element) => getComputedStyle(element).animationName)).toBe('confetti-fall');
  await page.getByRole('button', { name: 'Motion on' }).click();
  await expect(page.locator('.confetti-piece')).toHaveCount(0);
});

test('all four screens pass automated WCAG accessibility checks', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const audit = async () => {
    await page.evaluate(() => document.fonts.ready);
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations).toEqual([]);
  };
  await audit();
  await page.getByRole('button', { name: /tap to begin/i }).click();
  await audit();
  await page.getByRole('button', { name: 'Open the envelope — for you, obviously.' }).click();
  await audit();
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await audit();
  await page.getByRole('button', { name: 'Back to the question' }).click();
  await page.getByRole('button', { name: 'NO', exact: true }).click();
  await audit();
});

test('NO dodges the mouse three times within its own space, then stays clickable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openNote(page);
  const no = page.getByRole('button', { name: 'NO', exact: true });
  await no.scrollIntoViewIfNeeded();
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
  for (let hop = 0; hop < 3; hop += 1) {
    await page.mouse.move(0, 0);
    const before = await no.boundingBox();
    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
    await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
    const after = await no.boundingBox();
    expect(after).not.toEqual(before);
    const arena = await page.locator('.no-playground').boundingBox();
    expect(after.x).toBeGreaterThanOrEqual(arena.x);
    expect(after.y).toBeGreaterThanOrEqual(arena.y);
    expect(after.x + after.width).toBeLessThanOrEqual(arena.x + arena.width);
    expect(after.y + after.height).toBeLessThanOrEqual(arena.y + arena.height);
    expect(after.y).toBeGreaterThanOrEqual(0);
    expect(after.y + after.height).toBeLessThanOrEqual(page.viewportSize().height);
    await expectNoOverflow(page);
  }
  await expect(page.locator('.no-pressure')).toHaveText('Okay, I’ll stop teasing. Your answer is yours.');
  const settled = await no.boundingBox();
  await page.mouse.move(0, 0);
  await no.hover();
  expect(await no.boundingBox()).toEqual(settled);
  await no.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("That's completelyokay.");
});

test('NO moves on touch without accidentally declining and accepts the fourth tap', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Touch behavior is exercised by the mobile project.');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openNote(page);
  const no = page.getByRole('button', { name: 'NO', exact: true });
  for (let hop = 0; hop < 3; hop += 1) {
    await no.tap();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Will you be my girlfriend?');
    await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
  }
  await no.tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("That's completelyokay.");
});

test('keyboard users can choose NO immediately even with motion on', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openNote(page);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'YES', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'NO', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("That's completelyokay.");
});

test('small landscape layouts remain usable', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await openNote(page);
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await expect(page.getByText('I promise to treat you right and not break your heart.')).toBeVisible();
});
