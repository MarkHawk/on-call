// Section 6 scoring, with a paused fake clock so time bonuses are exact.
const { test, expect } = require('@playwright/test');
const { open, progress, stored, startShift, play, noOverflow } = require('./helpers');

async function begin(page, ids, saved = progress({ rank: 'tier3' })) {
  await page.clock.install({ time: new Date('2026-11-30T22:00:00') });
  await open(page, { deal: ids, saved });
  await page.clock.pauseAt(new Date('2026-11-30T22:00:01'));
  await startShift(page, '3');
}
const points = (page) => page.locator('#fixes').getByText(/^\d+ points$/);
const breakdown = (page) => page.locator('#breakdown');

test('a perfect instant ticket scores the 1,350 maximum', async ({ page }) => {
  await begin(page, ['T-007']);
  await play(page);
  await expect(points(page)).toHaveText('1350 points');
  await expect(breakdown(page)).toContainText('Time bonus (3:00 left)+150');
  await expect(breakdown(page)).toContainText('Postmortem+200');
  await expect(page.locator('#fixes .grade')).toHaveText('A');
});

test('time bonus is floor(150 x remaining share) at resolution', async ({ page }) => {
  await begin(page, ['T-007']);
  await page.clock.runFor(61_000); // 61 of 180 seconds: floor(150 * 119/180) = 99
  await play(page);
  await expect(breakdown(page)).toContainText('+99');
  await expect(points(page)).toHaveText(String(1000 + 99 + 200) + ' points');
});

test('after an SLA breach play continues, with no bonus and no penalty', async ({ page }) => {
  await begin(page, ['T-007']);
  await page.clock.runFor(200_000);
  await expect(page.locator('#slamsg')).toHaveText('SLA breached. Continue investigating and aim for a safe resolution.');
  await expect(page.locator('#clock')).toHaveText('+0:20');
  await play(page);
  await expect(points(page)).toHaveText('1200 points');
  await noOverflow(page);
});

test('hint costs are 50/150/300/600 and a postmortem miss loses 200', async ({ page }) => {
  await begin(page, ['T-007']);
  await play(page, { hints: 3, pm: false });
  await expect(breakdown(page)).toContainText('Hints (3)−500');
  await expect(points(page)).toHaveText(String(1000 + 150 - 500) + ' points');
});

test('fix penalties rise from wrong to collateral to trap', async ({ page }) => {
  await begin(page, ['T-007', 'T-008', 'T-011']);
  await play(page, { mistakes: ['wrong'] });
  await expect(points(page)).toHaveText(String(1350 - 150) + ' points');
  await page.click('#next');
  await play(page, { mistakes: ['collateral'] });
  await expect(points(page)).toHaveText(String(1000 - 300 + 200) + ' points'); // no time bonus either
  await page.click('#next');
  await play(page, { mistakes: ['trap'] });
  await expect(points(page)).toHaveText(String(1000 - 500 + 200) + ' points');
  await expect(breakdown(page)).toContainText('Time bonus (lost after an unsafe fix)+0');
});

test('a partial fix costs 50 and keeps the time bonus', async ({ page }) => {
  await begin(page, ['T-037']);
  await play(page, { end: 'partial' });
  await expect(points(page)).toHaveText(String(1000 + 150 - 50 + 200) + ' points');
});

test('ticket scores are clamped at zero', async ({ page }) => {
  await begin(page, ['T-007']);
  await play(page, { hints: 4, mistakes: ['trap', 'collateral', 'wrong'], pm: false });
  await expect(points(page)).toHaveText('0 points');
});

async function shiftOf(page, plays) {
  const ids = ['T-007', 'T-008', 'T-011', 'T-015', 'T-025', 'T-031'];
  await begin(page, ids);
  for (const opts of plays) { await play(page, opts); await page.click('#next'); }
}

test('a near-perfect shift grades A', async ({ page }) => {
  await shiftOf(page, [{}, {}, {}, {}, {}, { mistakes: ['wrong'] }]);
  await expect(page.locator('#endgrade')).toHaveText('A'); // 7950 / 8100
  await expect(page.locator('#endstats')).toContainText('Score7950 of 8100');
});

test('one trap caps an otherwise A shift at B', async ({ page }) => {
  await shiftOf(page, [{}, {}, {}, {}, {}, { mistakes: ['trap'] }]);
  await expect(page.locator('#endstats')).toContainText('Score7450 of 8100'); // 92%
  await expect(page.locator('#endgrade')).toHaveText('B');
  await expect(page.locator('#endstats')).toContainText('capped after an unsafe fix');
});

test('grade thresholds are 85/70/50 percent of the shift maximum', async ({ page }) => {
  // Three tickets, maximum 4050. Escalating one: 2700 = 66.7% -> C.
  await begin(page, ['T-007', 'T-008', 'T-011']);
  await play(page); await page.click('#next');
  await play(page); await page.click('#next');
  await play(page, { end: 'escalate' }); await page.click('#next');
  await expect(page.locator('#endstats')).toContainText('Score2700 of 4050');
  await expect(page.locator('#endgrade')).toHaveText('C');
});

test('best scores are kept per shift length, apart from the legacy best', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-30T22:00:00') });
  await open(page, { deal: ['T-007'] });
  await page.evaluate(() => localStorage.setItem('oncall-best2', '3100'));
  await page.reload();
  await page.clock.pauseAt(new Date('2026-11-30T22:00:01'));
  await expect(page.locator('#best')).toHaveText('Legacy best (old scoring): 3100 points.');
  await startShift(page, '5');
  await play(page);
  await page.click('#next');
  await page.click('#again');
  await expect(page.locator('#best')).toHaveText('Best shifts: 5 tickets 1350. Legacy best (old scoring): 3100 points.');
  const p = await stored(page);
  expect(p.bestScores).toEqual({ 5: 1350 });
  expect(await page.evaluate(() => localStorage.getItem('oncall-best2'))).toBe('3100');
});
