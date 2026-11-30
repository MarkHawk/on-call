// Ticket unlocking by rank and short-shift dealing.
const { test, expect } = require('@playwright/test');
const { open, progress, startShift, currentId, play, noOverflow, BY_ID, TICKETS } = require('./helpers');

/** Start a full-queue shift and return its length. */
async function fullQueue(page) {
  await startShift(page, 'all');
  const text = await page.locator('#tkno').textContent();
  return Number(text.match(/of (\d+)/)[1]);
}

test('new players see only difficulty 1 tickets', async ({ page }) => {
  await open(page);
  await expect(page.locator('#queue')).toContainText('11 tickets unlocked, 45 locked until promotion');
  await expect(page.locator('#alllabel')).toHaveText('Full unlocked queue (11)');
  await noOverflow(page);
  expect(await fullQueue(page)).toBe(11);
  const seen = new Set();
  for (let i = 0; i < 11; i++) {
    const id = await currentId(page);
    seen.add(id);
    expect(BY_ID[id].difficulty).toBe(1);
    await expect(page.locator('#ticket')).toContainText('Difficulty 1');
    if (i < 10) { await play(page); await page.click('#next'); }
  }
  expect(seen.size).toBe(11);
});

test('Identity Support Engineers get difficulties 1 and 2 (40 tickets)', async ({ page }) => {
  await open(page, { saved: progress({ rank: 'tier2' }) });
  await expect(page.locator('#queue')).toContainText('40 tickets unlocked, 16 locked');
  expect(await fullQueue(page)).toBe(40);
});

for (const rank of ['tier3', 'incident_lead']) {
  test(`${rank} has all 56 tickets`, async ({ page }) => {
    await open(page, { saved: progress({ rank }) });
    await expect(page.locator('#queue')).toContainText('56 tickets unlocked. Every ticket is unlocked.');
    expect(await fullQueue(page)).toBe(56);
  });
}

test('locked tickets cannot be forced into a shift', async ({ page }) => {
  await open(page, { deal: ['T-001', 'T-007'] });
  await startShift(page, '3');
  expect(await currentId(page)).toBe('T-007');
  await expect(page.locator('#tkno')).toHaveText('ticket 1 of 1');
});

test('the next promotion and its requirements are shown', async ({ page }) => {
  await open(page, { saved: progress({ resolved: ['T-007', 'T-008', 'T-009'], mastered: ['T-011'] }) });
  await expect(page.locator('#career')).toContainText('Next promotion: Identity Support Engineer.');
  await expect(page.locator('#career .req').nth(0)).toHaveText('Distinct difficulty-1 faults resolved3/5');
  await expect(page.locator('#career .req').nth(1)).toHaveText('Difficulty-1 faults mastered1/3');
});

test('short shifts prefer unresolved faults at the top difficulty and never repeat a pack', async ({ page }) => {
  // Tier 2: resolve every difficulty-2 fault but three, so those three must be dealt first.
  const d2 = TICKETS.filter((t) => t.difficulty === 2);
  const open3 = ['case-2dc411', 'case-709f7a', 'case-13a5c3'];
  const resolved = d2.filter((t) => !open3.includes(t.pack)).map((t) => t.id);
  for (let run = 0; run < 5; run++) {
    await open(page, { saved: progress({ rank: 'tier2', resolved }) });
    await startShift(page, '5');
    const ids = [];
    for (let i = 0; i < 5; i++) {
      ids.push(await currentId(page));
      await play(page);
      if (i < 4) await page.click('#next');
    }
    const packs = ids.map((id) => BY_ID[id].pack);
    expect(new Set(packs).size).toBe(5);
    expect(packs.slice(0, 3).sort()).toEqual([...open3].sort());
    // Next come unseen tickets; all were unseen, so the order after that is random but still unlocked.
    for (const id of ids) expect(BY_ID[id].difficulty).toBeLessThanOrEqual(2);
  }
});
