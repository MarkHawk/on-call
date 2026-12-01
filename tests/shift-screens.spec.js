// The 22:00 briefing and the 06:00 handover report.
const { test, expect } = require('@playwright/test');
const { open, progress, stored, play, noOverflow, CONFIG } = require('./helpers');

async function begin(page, ids, saved) {
  await open(page, { deal: ids, saved });
  await page.click('#go');
}

test('the briefing shows 22:00, rank, open tickets, shift number and a set message', async ({ page }) => {
  await begin(page, ['T-007', 'T-011'], progress({ shifts: 4 }));
  await expect(page.locator('#brief')).toBeVisible();
  await expect(page.locator('#brieftitle')).toHaveText('Shift 5 starts at 22:00');
  expect(CONFIG.messages.briefings).toContain(await page.locator('#briefmsg').textContent());
  const rows = page.locator('#briefrows');
  await expect(rows).toContainText('On callIdentity Support Analyst');
  await expect(rows).toContainText('Open tickets2');
  await expect(rows).toContainText('Shift number5');
  await noOverflow(page);
  // The clock does not run during the briefing.
  await page.waitForTimeout(1200);
  await page.click('#takefirst');
  await expect(page.locator('#clock')).toHaveText('3:00');
});

test('the handover report summarises the shift', async ({ page }) => {
  await begin(page, ['T-007', 'T-037', 'T-015'], progress({ mastered: ['T-011'] }));
  await page.click('#takefirst');
  await play(page, { hints: 1 }); // mastered
  await page.click('#next');
  await play(page, { end: 'partial', hints: 2 });
  await page.click('#next');
  await play(page, { mistakes: ['trap'], end: 'escalate', hints: 3 });
  await page.click('#next');
  await expect(page.locator('#endtitle')).toHaveText('06:00 handover, shift 1');
  const stats = page.locator('#endstats');
  await expect(stats).toContainText('Resolved1 of 3, 1 partly');
  await expect(stats).toContainText('Within SLA1');
  await expect(stats).toContainText('Hints used6');
  await expect(stats).toContainText('Unsafe fixes1');
  await expect(stats).toContainText('New masteries1');
  await expect(page.locator('#masteries')).toHaveText('Mastered: T-007 (OIDC & API tokens)');
  const notes = CONFIG.messages.supervisorNotes;
  const shown = await page.locator('#notes li').allTextContents();
  expect(shown).toEqual([notes.mastery, notes.unsafeFix, notes.highHintUse, notes.unresolved]);
  await expect(page.locator('#progress')).toContainText('Next promotion: Identity Support Engineer.');
  await expect(page.locator('#endrows')).toContainText('T-037');
  await expect(page.locator('#endrows')).toContainText('partial fix');
  await expect(page.locator('#endrows')).toContainText('Escalated · 0');
  await noOverflow(page);
  const p = await stored(page);
  expect(p.lastShift).toMatchObject({ number: 1, kind: '3', tickets: [{ id: 'T-007' }, { id: 'T-037' }, { id: 'T-015' }] });
});

test('a clean shift gets the clean-shift note only', async ({ page }) => {
  await begin(page, ['T-011'], progress({ mastered: ['T-011'] }));
  await page.click('#takefirst');
  await play(page);
  await page.click('#next');
  expect(await page.locator('#notes li').allTextContents()).toEqual([CONFIG.messages.supervisorNotes.cleanShift]);
});

test('the promotion notice appears once, on the report of the shift that earned it', async ({ page }) => {
  await begin(page, ['T-025'], progress({ resolved: ['T-015'], mastered: ['T-007', 'T-009', 'T-011'] }));
  await page.click('#takefirst');
  await play(page);
  await page.click('#next');
  await expect(page.locator('#promotion')).toBeVisible();
  await expect(page.locator('#progress')).toContainText('Next promotion: Senior Identity Engineer.');
  await page.click('#again');
  await page.click('#go');
  await page.click('#takefirst');
  await play(page);
  await page.click('#next');
  await expect(page.locator('#promotion')).toHaveCount(0);
});

test('the top rank sees the maximum rank message on the report', async ({ page }) => {
  await begin(page, ['T-001'], progress({ rank: 'incident_lead' }));
  await page.click('#takefirst');
  await play(page);
  await page.click('#next');
  await expect(page.locator('#progress')).toContainText(CONFIG.messages.maximumRank);
});
