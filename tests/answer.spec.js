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
  expect(answers[0]).toEqual({ answer: 'yes' });
});

test('a NO is sent to the sender too', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const answers = await captureAnswers(page);
  await openNote(page);
  await page.getByRole('button', { name: 'NO', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('okay');
  await expect.poll(() => answers.length).toBe(1);
  expect(answers[0]).toEqual({ answer: 'no' });
});

test('the same answer is only ever sent once', async ({ page }) => {
  const answers = await captureAnswers(page);
  await openNote(page);
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await page.getByRole('button', { name: 'Back to the question' }).click();
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await expect.poll(() => answers.length).toBe(1);
  expect(answers[0]).toEqual({ answer: 'yes' });
});

test('the answer still shows if the notification endpoint is unavailable', async ({ page }) => {
  await page.route('**/api/answer', (route) => route.abort('failed'));
  await openNote(page);
  await page.getByRole('button', { name: 'YES', exact: true }).click();
  await expect(page.getByText('I promise to treat you right and not break your heart.')).toBeVisible();
});
