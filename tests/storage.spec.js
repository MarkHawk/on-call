// Saved progress: fresh state when missing or corrupt, and play without storage.
const { test, expect } = require('@playwright/test');
const { open, stored, progress, startShift, play, noOverflow, KEY } = require('./helpers');

test('a new player gets fresh state at the first rank', async ({ page }) => {
  await open(page);
  const p = await stored(page);
  expect(p).toMatchObject({ version: 1, highestRank: 'tier1', shiftsCompleted: 0, ticketStats: {}, familyHistory: {} });
  await expect(page.locator('#nosave')).toBeHidden();
  await noOverflow(page);
});

for (const [name, raw] of [['not JSON', '{oops'], ['wrong version', JSON.stringify({ ...progress(), version: 99 })],
  ['unknown rank', JSON.stringify(progress({ rank: 'boss' }))], ['missing fields', '{"version":1}']]) {
  test(`corrupt saved state (${name}) is replaced with fresh state`, async ({ page }) => {
    await open(page, { raw });
    const p = await stored(page);
    expect(p.highestRank).toBe('tier1');
    expect(p.ticketStats).toEqual({});
  });
}

test('valid saved state is kept', async ({ page }) => {
  await open(page, { saved: progress({ rank: 'tier2', resolved: ['T-007'], shifts: 4 }) });
  const p = await stored(page);
  expect(p.highestRank).toBe('tier2');
  expect(p.shiftsCompleted).toBe(4);
  expect(p.ticketStats['T-007'].resolved).toBe(true);
});

test('with storage blocked the game still plays and says progress will not be saved', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page, { blockStorage: true });
  await expect(page.locator('#nosave')).toBeVisible();
  await noOverflow(page);
  await startShift(page, '3');
  await play(page);
  expect(errors).toEqual([]);
});
