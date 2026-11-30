// Recording resolution, mastery and weakness per completed ticket.
const { test, expect } = require('@playwright/test');
const { open, progress, stored, startShift, play, noOverflow } = require('./helpers');

async function playOne(page, id, opts, saved) {
  await open(page, { deal: [id], saved });
  await startShift(page, '3');
  await play(page, opts);
  return stored(page);
}

test('a clean first fix with one hint and the right root cause is mastered', async ({ page }) => {
  const p = await playOne(page, 'T-007', { hints: 1 });
  expect(p.ticketStats['T-007']).toEqual({ attempts: 1, resolved: true, mastered: true });
  expect(p.familyHistory.oidc).toEqual([1]);
  await expect(page.locator('#fixes')).toContainText('Mastered');
  await noOverflow(page);
});

test('two hints prevent mastery but not resolution', async ({ page }) => {
  const p = await playOne(page, 'T-007', { hints: 2 });
  expect(p.ticketStats['T-007']).toEqual({ attempts: 1, resolved: true, mastered: false });
  expect(p.familyHistory.oidc).toEqual([3]); // hints are cumulative: 1 + 2
});

test('a wrong postmortem prevents mastery but not resolution', async ({ page }) => {
  const p = await playOne(page, 'T-011', { pm: false });
  expect(p.ticketStats['T-011']).toMatchObject({ resolved: true, mastered: false });
  expect(p.familyHistory.saml).toEqual([0]);
});

test('a wrong first fix prevents mastery; each non-correct selection adds weakness', async ({ page }) => {
  const p = await playOne(page, 'T-007', { hints: 4, mistakes: ['wrong', 'collateral', 'trap'] });
  expect(p.ticketStats['T-007']).toMatchObject({ resolved: true, mastered: false });
  expect(p.familyHistory.oidc).toEqual([1 + 2 + 3 + 4 + 2 + 3 + 4]);
});

test('a partial fix is resolved, not correct: it does not count for promotion', async ({ page }) => {
  const p = await playOne(page, 'T-037', { end: 'partial' });
  expect(p.ticketStats['T-037']).toEqual({ attempts: 1, resolved: false, mastered: false });
  expect(p.familyHistory.mfa).toEqual([1]);
  await expect(page.locator('#fixes')).toContainText('Resolved, not correct');
});

test('escalating leaves the ticket unresolved with weakness +4 and shows the root cause', async ({ page }) => {
  const p = await playOne(page, 'T-015', { hints: 1, mistakes: ['wrong'], end: 'escalate' });
  expect(p.ticketStats['T-015']).toEqual({ attempts: 1, resolved: false, mastered: false });
  expect(p.familyHistory.radius).toEqual([1 + 2 + 4]);
  await expect(page.locator('#fixes')).toContainText('Escalated to the morning shift');
  await expect(page.locator('#fixes')).toContainText('Root cause:');
  await expect(page.locator('#fixes .ev').first()).toBeVisible();
  await expect(page.locator('#score')).toHaveText('0');
  await noOverflow(page);
});

test('rolling weakness keeps the last five attempts and falls with better attempts', async ({ page }) => {
  const saved = progress({ history: { oidc: [9, 8, 7, 6, 5] } });
  const p = await playOne(page, 'T-007', {}, saved);
  expect(p.familyHistory.oidc).toEqual([8, 7, 6, 5, 0]);
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  expect(avg(p.familyHistory.oidc)).toBeLessThan(avg(saved.familyHistory.oidc));
});

test('a refresh keeps completed tickets and discards the unfinished one', async ({ page }) => {
  await open(page, { deal: ['T-007', 'T-011'] });
  await startShift(page, '3');
  await play(page);
  await page.click('#next');
  await page.click('[data-hint="0"]');
  await page.reload();
  const p = await stored(page);
  expect(Object.keys(p.ticketStats)).toEqual(['T-007']);
  expect(p.familyHistory).toEqual({ oidc: [0] });
  await expect(page.locator('#start')).toBeVisible();
});

test('replaying a ticket adds an attempt', async ({ page }) => {
  const p = await playOne(page, 'T-007', {}, progress({ resolved: ['T-007'] }));
  expect(p.ticketStats['T-007'].attempts).toBe(2);
});
