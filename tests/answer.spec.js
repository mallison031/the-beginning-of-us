import { test, expect } from '@playwright/test';

async function openNote(page) {
  await page.goto('/');
  await page.getByRole('button', { name: /tap to begin/i }).click();
  await page.getByRole('button', { name: /^Open the envelope/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Will you be my girlfriend?');
}

async function captureAnswers(page) {
  const answers = [];
  await page.route('**/api/answer', (route) => {
    answers.push(route.request().postDataJSON());
    return route.fulfill({ status: 204 });
  });
  return answers;
}

test('a YES is sent to the sender once she accepts', async ({ page }) => {
  const answers = await captureAnswers(page);
  await openNote(page);
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await expect(page.getByText('I promise to treat you right and not break your heart.')).toBeVisible();
  await expect.poll(() => answers.length).toBe(1);
  expect(answers[0]).toEqual({ answer: 'yes', name: '' });
});

test('a NO is sent to the sender too', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const answers = await captureAnswers(page);
  await openNote(page);
  await page.getByRole('button', { name: 'NO', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('okay');
  await expect.poll(() => answers.length).toBe(1);
  expect(answers[0]).toEqual({ answer: 'no', name: '' });
});

test('the name typed on the cover travels with the answer', async ({ page }) => {
  const answers = await captureAnswers(page);
  await page.goto('/');
  await page.getByLabel('Your name').fill('  Amara   Bello ');
  await page.getByRole('button', { name: /tap to begin/i }).click();
  await page.getByRole('button', { name: /^Open the envelope/ }).click();
  await expect(page.locator('.salutation')).toHaveText('Hey Amara Bello,');
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await expect.poll(() => answers.length).toBe(1);
  expect(answers[0]).toEqual({ answer: 'yes', name: 'Amara Bello' });
});

test('the accepted screen offers a receipt she can open', async ({ page }) => {
  await page.route('**/api/answer', (route) => route.fulfill({ status: 204 }));
  await page.goto('/');
  await page.getByLabel('Your name').fill('Amara');
  await page.getByRole('button', { name: /tap to begin/i }).click();
  await page.getByRole('button', { name: /^Open the envelope/ }).click();
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await expect(page.getByRole('button', { name: /Your receipt/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible();
  await page.getByRole('button', { name: /Your receipt/ }).click();
  await expect(page.locator('.receipt-content h1')).toContainText('yes.');
  await expect(page.locator('.receipt-details')).toContainText('Amara');
  await expect(page.locator('.receipt-details')).toContainText('Yes');
});

test('the result screen can mail the receipt to the visitor', async ({ page }) => {
  await page.route('**/api/answer', (route) => route.fulfill({ status: 204 }));
  const mails = [];
  await page.route('**/api/receipt', (route) => {
    mails.push(route.request().postDataJSON());
    return route.fulfill({ status: 204 });
  });
  await page.goto('/');
  await page.getByLabel('Your name').fill('Amara');
  await page.getByRole('button', { name: /tap to begin/i }).click();
  await page.getByRole('button', { name: /^Open the envelope/ }).click();
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await page.getByLabel('Or have it mailed to you').fill('amara@example.com');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('.receipt-status')).toHaveText('On its way to amara@example.com.');
  expect(mails).toEqual([{ email: 'amara@example.com', name: 'Amara', answer: 'yes' }]);
  await expect(page.getByRole('button', { name: 'Sent' })).toBeDisabled();
});

test('a malformed email is caught before anything is sent', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/answer', (route) => route.fulfill({ status: 204 }));
  const mails = [];
  await page.route('**/api/receipt', (route) => {
    mails.push(route.request().postDataJSON());
    return route.fulfill({ status: 204 });
  });
  await page.goto('/');
  await page.getByRole('button', { name: /tap to begin/i }).click();
  await page.getByRole('button', { name: /^Open the envelope/ }).click();
  await page.getByRole('button', { name: 'NO', exact: true }).click();
  await page.getByLabel('Or have it mailed to you').fill('amara@example');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('.receipt-status')).toHaveText('That email looks a little off.');
  expect(mails).toHaveLength(0);
});

test('a receipt link opens the receipt with no cover', async ({ page }) => {
  const token = Buffer.from(JSON.stringify({ n: 'Amara Bello', a: 'yes', t: Date.UTC(2026, 10, 18, 12, 0) })).toString('base64url');
  await page.goto(`/#receipt=${token}`);
  await expect(page.locator('.cover')).toHaveCount(0);
  await expect(page.locator('.receipt-content h1')).toContainText('yes.');
  await expect(page.locator('.receipt-details')).toContainText('Amara Bello');
  await expect(page.locator('.receipt-details')).toContainText('Kept');
});

test('a garbage receipt link falls back to the note', async ({ page }) => {
  await page.goto('/#receipt=not-a-receipt');
  await expect(page.locator('.cover')).toBeVisible();
  await expect(page.getByRole('button', { name: /tap to begin/i })).toBeVisible();
});

test('the greeting falls back to "Hey you," when no name is given', async ({ page }) => {
  await openNote(page);
  await expect(page.locator('.salutation')).toHaveText('Hey you,');
});

test('the same answer is only ever sent once', async ({ page }) => {
  const answers = await captureAnswers(page);
  await openNote(page);
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await page.getByRole('button', { name: 'Back to the question' }).click();
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await expect.poll(() => answers.length).toBe(1);
  expect(answers[0]).toEqual({ answer: 'yes', name: '' });
});

test('the answer still shows if the notification endpoint is unavailable', async ({ page }) => {
  await page.route('**/api/answer', (route) => route.abort('failed'));
  await openNote(page);
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await expect(page.getByText('I promise to treat you right and not break your heart.')).toBeVisible();
});
