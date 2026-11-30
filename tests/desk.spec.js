// Start screen: career progress, weak spots, refresher shifts and reset.
const { test, expect } = require('@playwright/test');
const { open, progress, stored, startShift, play, currentId, noOverflow, BY_ID, KEY } = require('./helpers');

test('career progress shows rank, shifts and the next promotion', async ({ page }) => {
  await open(page, { saved: progress({ rank: 'tier2', shifts: 7, resolved: ['T-005'] }) });
  await expect(page.locator('#rankname')).toHaveText('Identity Support Engineer');
  await expect(page.locator('#career')).toContainText('shifts completed: 7');
  await expect(page.locator('#career')).toContainText('Next promotion: Senior Identity Engineer.');
  await expect(page.locator('#career .req').nth(0)).toHaveText('Distinct difficulty-2 faults resolved1/8');
  await noOverflow(page);
});

test('Incident Leads see the top-rank message instead of requirements', async ({ page }) => {
  await open(page, { saved: progress({ rank: 'incident_lead' }) });
  await expect(page.locator('#career')).toContainText("You're the escalation point for the identity estate.");
  await expect(page.locator('#career .req')).toHaveCount(0);
});

test('weak spots label each family by its rolling average', async ({ page }) => {
  await open(page, { saved: progress({ history: { saml: [0, 1], oidc: [2, 2, 1], radius: [5, 3], mfa: [7] } }) });
  const level = (f) => page.locator(`.fam[data-family="${f}"] .lv`);
  await expect(level('saml')).toHaveText('Strong (0.5)');
  await expect(level('oidc')).toHaveText('Developing (1.7)');
  await expect(level('radius')).toHaveText('Needs practice (4.0)');
  await expect(level('mfa')).toHaveText('Insufficient evidence');
  await expect(level('ldap')).toHaveText('Insufficient evidence');
  await noOverflow(page);
});

test('the refresher recommends the worst unlocked family and deals up to three of its tickets', async ({ page }) => {
  // LDAP scores worst but has no difficulty-1 tickets, so tier 1 is sent to RADIUS (worse than OIDC).
  await open(page, { saved: progress({ history: { ldap: [9, 9], radius: [5, 4], oidc: [3, 3] } }) });
  await expect(page.locator('#recommend')).toHaveText('Recommended refresher: RADIUS. Recent investigations required additional assistance or unsuccessful fixes.');
  await page.click('#refresher');
  if (await page.locator('#brief').isVisible()) await page.click('#takefirst');
  await expect(page.locator('#tkno')).toHaveText('ticket 1 of 1'); // RADIUS has one difficulty-1 ticket
  const t = BY_ID[await currentId(page)];
  expect(t.id).toBe('T-015');
  await play(page);
  await page.click('#next');
  // The refresher counts towards progression.
  const p = await stored(page);
  expect(p.ticketStats['T-015'].resolved).toBe(true);
  expect(p.shiftsCompleted).toBe(1);
});

test('a tier 3 refresher deals three tickets from three different faults', async ({ page }) => {
  await open(page, { saved: progress({ rank: 'tier3', history: { reverse_proxy: [6, 6] } }) });
  await page.click('#refresher');
  if (await page.locator('#brief').isVisible()) await page.click('#takefirst');
  await expect(page.locator('#tkno')).toHaveText('ticket 1 of 3');
  const packs = [];
  for (let i = 0; i < 3; i++) {
    const t = BY_ID[await currentId(page)];
    expect(['case-2c3ffc', 'case-983c21', 'case-e1e875', 'case-5b9b04', 'case-772e2a', 'case-9454ce', 'case-b457c2']).toContain(t.pack);
    packs.push(t.pack);
    await play(page, { end: 'escalate' });
    await page.click('#next');
  }
  expect(new Set(packs).size).toBe(3);
});

test('no refresher is offered without a family needing practice', async ({ page }) => {
  await open(page, { saved: progress({ history: { saml: [2, 2] } }) });
  await expect(page.locator('#refresher')).toHaveCount(0);
});

test('reset career progress asks first and clears progress when confirmed', async ({ page }) => {
  await open(page, { saved: progress({ rank: 'tier3', shifts: 3, history: { saml: [5, 5] } }) });
  const messages = [];
  page.once('dialog', (d) => { messages.push(d.message()); d.dismiss(); });
  await page.click('#reset');
  expect((await stored(page)).highestRank).toBe('tier3');
  page.once('dialog', (d) => { messages.push(d.message()); d.accept(); });
  await page.click('#reset');
  expect(messages[0]).toBe('Reset your career progress? This will remove your rank, mastery records and shift history from this browser.');
  const p = await stored(page);
  expect(p).toMatchObject({ highestRank: 'tier1', shiftsCompleted: 0, ticketStats: {}, familyHistory: {} });
  await expect(page.locator('#rankname')).toHaveText('Identity Support Analyst');
  await expect(page.locator('#queue')).toContainText('11 tickets unlocked');
});

test('with storage blocked, progress is kept in memory for the session', async ({ page }) => {
  await open(page, { blockStorage: true, deal: ['T-007'] });
  await startShift(page, '3');
  await play(page);
  await page.click('#next');
  await page.click('#again');
  await expect(page.locator('#career')).toContainText('shifts completed: 1');
  await expect(page.locator('#career .req').nth(0)).toHaveText('Distinct difficulty-1 faults resolved1/5');
  await expect(page.locator('#nosave')).toBeVisible();
});
