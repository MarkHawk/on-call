// Promotions: checked at shift end, by distinct pack per difficulty, never demoting.
const { test, expect } = require('@playwright/test');
const { open, progress, stored, startShift, play, noOverflow } = require('./helpers');

// Tier 1 one fault short of promotion: four difficulty-1 faults resolved, three of them mastered.
const NEARLY = progress({ resolved: ['T-015'], mastered: ['T-007', 'T-009', 'T-011'] });

async function shift(page, ids, saved, plays) {
  await open(page, { deal: ids, saved });
  await startShift(page, '3');
  for (let i = 0; i < plays.length; i++) {
    await play(page, plays[i]);
    await page.click('#next');
  }
}

test('promotion happens at shift end, not when the requirement is met', async ({ page }) => {
  await open(page, { deal: ['T-025', 'T-031'], saved: NEARLY });
  await startShift(page, '3');
  await play(page);
  expect((await stored(page)).highestRank).toBe('tier1');
  await page.click('#next');
  await play(page, { end: 'escalate' });
  expect((await stored(page)).highestRank).toBe('tier1');
  await page.click('#next');
  await expect(page.locator('#promotion')).toContainText('Promotion confirmed');
  await expect(page.locator('#promotion')).toContainText('Identity Support Engineer');
  await expect(page.locator('#promotion')).toContainText('29 additional tickets unlocked.');
  const p = await stored(page);
  expect(p.highestRank).toBe('tier2');
  expect(p.shiftsCompleted).toBe(1);
  await noOverflow(page);
  await page.click('#again');
  await expect(page.locator('#queue')).toContainText('40 tickets unlocked');
});

test('a promotion earned in a shift ended early is applied, and the unfinished ticket is discarded', async ({ page }) => {
  await open(page, { deal: ['T-025', 'T-031'], saved: NEARLY });
  await startShift(page, '3');
  await play(page);
  await page.click('#next');
  await page.click('[data-hint="0"]');
  await page.click('#endshift');
  await page.click('#endyes');
  await expect(page.locator('#end')).toBeVisible();
  await expect(page.locator('#promotion')).toContainText('Identity Support Engineer');
  const p = await stored(page);
  expect(p.highestRank).toBe('tier2');
  expect(p.shiftsCompleted).toBe(1);
  expect(p.ticketStats['T-031']).toBeUndefined();
  expect(p.familyHistory.reverse_proxy).toBeUndefined();
});

test('ending a shift with nothing completed shows the handover, counts the shift and promotes no one', async ({ page }) => {
  await open(page, { saved: NEARLY });
  await startShift(page, '3');
  await page.click('#endshift');
  await page.click('#endyes');
  await expect(page.locator('#end')).toBeVisible();
  await expect(page.locator('#promotion')).toHaveCount(0);
  const p = await stored(page);
  expect(p.shiftsCompleted).toBe(1);
  expect(p.highestRank).toBe('tier1');
});

test('repeating an easy fault cannot farm a promotion', async ({ page }) => {
  // T-007 and T-008 are variants of the same fault as T-007 already mastered.
  await shift(page, ['T-007', 'T-008', 'T-007'], NEARLY, [{}, {}, {}]);
  await expect(page.locator('#end')).toBeVisible();
  await expect(page.locator('#promotion')).toHaveCount(0);
  expect((await stored(page)).highestRank).toBe('tier1');
  await page.click('#again');
  await expect(page.locator('#career .req').nth(0)).toHaveText('Distinct difficulty-1 faults resolved4/5');
});

test('duplicate variants count once per applicable difficulty', async ({ page }) => {
  // case-5cef42 has T-009 at difficulty 1 and T-010 at difficulty 2.
  await shift(page, ['T-009', 'T-010', 'T-008'], progress({ rank: 'tier2' }), [{}, {}, {}]);
  await page.click('#again');
  await expect(page.locator('#career .req').nth(0)).toHaveText('Distinct difficulty-2 faults resolved1/8');
  await expect(page.locator('#career .req').nth(1)).toHaveText('Difficulty-2 faults mastered1/5');
  // T-009 and T-010 are one fault, counted once at difficulty 1 and once at difficulty 2.
  const p = await stored(page);
  expect(Object.keys(p.ticketStats).sort()).toEqual(['T-008', 'T-009', 'T-010']);
});

test('ranks survive poor performance', async ({ page }) => {
  await shift(page, ['T-005', 'T-013', 'T-007'], progress({ rank: 'tier2' }),
    [{ end: 'escalate' }, { mistakes: ['trap'], hints: 4, end: 'escalate' }, { mistakes: ['trap', 'collateral'] }]);
  await expect(page.locator('#end')).toBeVisible();
  expect((await stored(page)).highestRank).toBe('tier2');
  await page.click('#again');
  await expect(page.locator('#queue')).toContainText('40 tickets unlocked');
});

test('Incident Lead needs a mastered fault in every family', async ({ page }) => {
  const all = require('../tickets/tickets.json').tickets.map((t) => t.id).filter((id) => !['T-005', 'T-006'].includes(id));
  const mastered = ['T-001', 'T-017', 'T-020', 'T-030', 'T-034', 'T-036', 'T-011', 'T-015', 'T-025'];
  const saved = progress({ rank: 'tier3', resolved: all, mastered });
  // Resolving LDAP without mastering it is not enough.
  await shift(page, ['T-005'], saved, [{ hints: 2 }]);
  expect((await stored(page)).highestRank).toBe('tier3');
  await page.click('#again');
  await expect(page.locator('#career .req').nth(2)).toHaveText('Families with 1 or more faults mastered8/9');
  await startShift(page, '3');
  await play(page);
  await page.click('#next');
  await expect(page.locator('#promotion')).toContainText('Identity Incident Lead');
  await expect(page.locator('#promotion')).not.toContainText('additional tickets');
  expect((await stored(page)).highestRank).toBe('incident_lead');
  await page.click('#again');
  await expect(page.locator('#queue')).toContainText('56 tickets unlocked');
});
