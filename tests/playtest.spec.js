// Play-test fixes: tool output on narrow screens, the handover after an empty shift, and tool links in hints.
const { test, expect } = require('@playwright/test');
const { open, stored, startShift, CONFIG } = require('./helpers');

test('on a narrow screen, opening a tool scrolls its output into view and focuses its heading', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, { deal: ['T-011'] });
  await startShift(page, '3');
  await page.click('[data-tool="recent-changes"]');
  const head = page.locator('#term .blk').last().locator('h3.t');
  await expect(head).toHaveText('Recent changes');
  await expect(head).toBeFocused();
  await expect(head).toBeInViewport();
  // The healthy comparison does the same, and says why names differ.
  await page.locator('#term .blk').last().locator('[data-cmp]').click();
  const healthy = page.locator('#term .blk').last();
  await expect(healthy.locator('h3.t')).toBeFocused();
  await expect(healthy.locator('h3.t')).toBeInViewport();
  await expect(healthy.locator('.healthy-note')).toContainText('other staff signing in normally');
});

test('ending a shift with nothing finished shows the handover and counts as a shift', async ({ page }) => {
  await open(page, { deal: ['T-007', 'T-011'] });
  await startShift(page, '3');
  await page.click('#endshift');
  await page.click('#endyes');
  await expect(page.locator('#end')).toBeVisible();
  await expect(page.locator('#endtitle')).toContainText('handover, shift 1');
  await expect(page.locator('#nonefinished')).toBeVisible();
  await expect(page.locator('#openrows')).toContainText('T-007');
  await expect(page.locator('#openrows')).toContainText('not finished');
  await expect(page.locator('#untouchedrows')).toContainText('T-011');
  await expect(page.locator('#endstats')).toContainText('Resolved0 of 2');
  const p = await stored(page);
  expect(p.shiftsCompleted).toBe(1);
  expect(p.ticketStats).toEqual({});
  expect(p.bestScores).toEqual({}); // nothing finished: no best score recorded
});

test('the handover explains that escalation scores nothing, unlike a wrong fix', async ({ page }) => {
  await open(page, { deal: ['T-007', 'T-011'] });
  await startShift(page, '3');
  await page.click('#escalate');
  await page.click('#endshift');
  await expect(page.locator('#escnote')).toContainText("Escalating isn't penalised: a wrong fix is");
  await expect(page.locator('#untouchedrows')).toContainText('T-011');
});

test('tool names in a hint are links that open the tool and expand its group', async ({ page }) => {
  await open(page, { deal: ['T-011'] });
  await startShift(page, '3');
  // T-011's pointer hint names the trusted keys and the SAML app log (in the closed Applications group).
  await page.click('[data-hint="0"]');
  await page.click('[data-hint="1"]');
  const link = page.locator('#hintlist .tl[data-open="logs-saml-sp"]');
  await expect(link).toHaveText('SAML app log');
  const group = page.locator('[data-tool="logs-saml-sp"]').locator('xpath=ancestor::details');
  await expect(group).not.toHaveAttribute('open', '');
  await link.click();
  await expect(group).toHaveAttribute('open', '');
  await expect(page.locator('[data-tool="logs-saml-sp"]')).toHaveClass(/used/);
  await expect(page.locator('#term .blk').last().locator('h3.t')).toHaveText('SAML app log');
  await expect(page.locator('#hintlist .tl[data-open="trusted-keys"]')).toHaveText('Trusted keys and certificates');
});

const NOTES = CONFIG.messages.supervisorNotes;

test('supervisor notes come from the counts: nothing finished never says all incidents were resolved', async ({ page }) => {
  await open(page, { deal: ['T-007', 'T-011'] });
  await startShift(page, '3');
  await page.click('#endshift');
  await page.click('#endyes');
  const shown = await page.locator('#notes li').allTextContents();
  expect(shown).toEqual([NOTES.noneResolved, NOTES.unresolved]);
  await expect(page.locator('#notes')).not.toContainText('All incidents resolved');
});

test('an escalated ticket shows "Escalated · 0" in the handover, not a letter grade', async ({ page }) => {
  await open(page, { deal: ['T-007'] });
  await startShift(page, '3');
  await page.click('#escalate');
  await page.click('#next');
  const row = page.locator('#endrows .rows > div');
  await expect(row).toHaveCount(1);
  await expect(row.locator('span').last()).toHaveText('Escalated · 0');
  await expect(row.locator('b[class^="g"]')).toHaveCount(0);
  // escalated only: nothing resolved, so no clean-shift note
  expect(await page.locator('#notes li').allTextContents()).toEqual([NOTES.noneResolved, NOTES.unresolved]);
});

test('a shift with every dealt ticket resolved correctly still gets the clean-shift note', async ({ page }) => {
  await open(page, { deal: ['T-007'] });
  await startShift(page, '3');
  await page.click('[data-fix="3"]'); // T-007's correct fix
  await page.click('[data-rc="0"]');
  await page.click('#next');
  await expect(page.locator('#notes li').first()).toHaveText(NOTES.cleanShift);
});
