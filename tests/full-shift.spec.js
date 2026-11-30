// A full five-ticket shift at each rank, dealt normally and played through the UI on every screen.
const { test, expect } = require('@playwright/test');
const { open, progress, stored, currentId, play, noOverflow, BY_ID, CONFIG } = require('./helpers');

for (const rank of CONFIG.ranks) {
  test(`a full shift as ${rank.name}`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page, { saved: progress({ rank: rank.id, shifts: 2 }) });
    await expect(page.locator('#rankname')).toHaveText(rank.name);
    await noOverflow(page);

    await page.click('.opt[data-len="5"]');
    await page.click('#go');
    await expect(page.locator('#brief')).toBeVisible();
    await expect(page.locator('#briefrows')).toContainText('On call' + rank.name);
    await expect(page.locator('#briefrows')).toContainText('Open tickets5');
    await noOverflow(page);
    await page.click('#takefirst');

    const plan = [{}, { hints: 1, mistakes: ['wrong'] }, { end: 'partial' }, { end: 'escalate' }, { hints: 2, pm: false }];
    const ids = [];
    for (let i = 0; i < plan.length; i++) {
      await expect(page.locator('#tkno')).toHaveText(`ticket ${i + 1} of 5`);
      const t = BY_ID[await currentId(page)];
      ids.push(t.id);
      expect(t.difficulty).toBeLessThanOrEqual(rank.maxDifficulty);
      if (i === 0) {
        // Investigate first: ask the user, run a tool and compare it with a healthy lab.
        if (t.ask_user && t.ask_user.length) await page.click('[data-q="0"]');
        await page.locator('button.tool').first().click();
        await expect(page.locator('#term .blk')).toHaveCount(1);
        const cmp = page.locator('#term [data-cmp]').first();
        if (await cmp.count()) await cmp.click();
        await noOverflow(page);
      }
      const opts = { ...plan[i] };
      if (opts.end === 'partial' && !t.fixes.some((f) => f.kind === 'partial')) delete opts.end;
      await play(page, opts);
      await noOverflow(page);
      await page.click('#next');
    }
    expect(new Set(ids.map((id) => BY_ID[id].pack)).size).toBe(5);

    await expect(page.locator('#end')).toBeVisible();
    await expect(page.locator('#endtitle')).toHaveText('06:00 handover, shift 3');
    await expect(page.locator('#endrows .rows > div')).toHaveCount(5);
    await expect(page.locator('#endgrade')).toHaveText(/^[ABCD]$/);
    await noOverflow(page);

    const p = await stored(page);
    expect(p.shiftsCompleted).toBe(3);
    expect(p.highestRank).toBe(rank.id); // one shift from scratch is never enough for promotion
    expect(Object.keys(p.ticketStats).sort()).toEqual([...ids].sort());
    expect(p.lastShift.tickets.map((x) => x.id)).toEqual(ids);
    expect(p.bestScores['5']).toBe(p.lastShift.score);

    await page.click('#again');
    await expect(page.locator('#start')).toBeVisible();
    await expect(page.locator('#career')).toContainText('shifts completed: 3');
    await noOverflow(page);
    expect(errors).toEqual([]);
  });
}
