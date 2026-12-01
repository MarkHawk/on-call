// End shift asks for confirmation in the page while a ticket is in progress.
const { test, expect } = require('@playwright/test');
const { open, stored, startShift, currentId, play, noOverflow } = require('./helpers');

const PROMPT = "End the shift now? The ticket you're working on won't be counted.";

test('End shift asks first while a ticket is in progress; Keep working carries on', async ({ page }) => {
  let dialogs = 0;
  page.on('dialog', (d) => { dialogs++; d.dismiss(); });
  await open(page, { deal: ['T-007', 'T-011'] });
  await startShift(page, '3');
  await play(page);
  await page.click('#next');
  await page.click('[data-hint="0"]');

  await page.click('#endshift');
  const prompt = page.locator('#endconfirm');
  await expect(prompt).toBeVisible();
  await expect(prompt.locator('#endq')).toHaveText(PROMPT);
  await expect(prompt.getByRole('button', { name: 'End shift' })).toBeVisible();
  await expect(prompt.getByRole('button', { name: 'Keep working' })).toBeFocused();
  await noOverflow(page);

  await page.click('#endno');
  await expect(prompt).toBeHidden();
  await expect(page.locator('#play')).toBeVisible();
  expect(await currentId(page)).toBe('T-011');
  await expect(page.locator('[data-hint="0"]')).toHaveClass(/taken/);

  await page.click('#endshift');
  await page.click('#endyes');
  await expect(page.locator('#end')).toBeVisible();
  await expect(page.locator('#endrows .rows > div')).toHaveCount(1);
  const p = await stored(page);
  expect(Object.keys(p.ticketStats)).toEqual(['T-007']);
  expect(p.shiftsCompleted).toBe(1);
  expect(dialogs).toBe(0); // no browser confirm dialog
});

test('a ticket still at its postmortem counts as in progress', async ({ page }) => {
  await open(page, { deal: ['T-007'] });
  await startShift(page, '3');
  await page.click('[data-fix="3"]'); // T-007's correct fix
  await page.click('#endshift');
  await expect(page.locator('#endconfirm')).toBeVisible();
});

test('no prompt when the current ticket is already completed', async ({ page }) => {
  await open(page, { deal: ['T-007', 'T-011'] });
  await startShift(page, '3');
  await play(page);
  await page.click('#endshift');
  await expect(page.locator('#end')).toBeVisible();
  await expect(page.locator('#endrows .rows > div')).toHaveCount(1);
});

test('the prompt closes when the next ticket loads', async ({ page }) => {
  await open(page, { deal: ['T-007', 'T-011'] });
  await startShift(page, '3');
  await page.click('#endshift');
  await play(page);
  await page.click('#next');
  await expect(page.locator('#endconfirm')).toBeHidden();
});
