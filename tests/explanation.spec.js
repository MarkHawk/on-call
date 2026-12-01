// The "What happened" panel and the runbook link on the result screen.
const { test, expect } = require('@playwright/test');
const { open, startShift, play, noOverflow, BY_ID } = require('./helpers');
const EXPLANATIONS = require('../src/explanations.json').packs;

const PARTS = [['what', 'What broke'], ['why_seen', 'Why the user saw this'], ['fix', 'The fix'],
  ['trap', 'Why the trap is wrong'], ['spot', 'Spot it next time']];

async function expectPanel(page, id) {
  const panel = page.locator('#explain');
  await expect(panel.locator('#explainh')).toHaveText('What happened');
  await expect(panel.locator('dt')).toHaveText(PARTS.map((p) => p[1]));
  const x = EXPLANATIONS[BY_ID[id].pack];
  await expect(panel.locator('dd')).toHaveText(PARTS.map((p) => x[p[0]]));
  // After the score, before the evidence.
  const order = await page.evaluate(() => {
    const at = (el) => [...document.querySelectorAll('#fixes *')].indexOf(el);
    const lines = [...document.querySelectorAll('#fixes .lbl')].find((e) => e.textContent === 'The lines that cracked it');
    const score = document.querySelector('#breakdown') || document.querySelector('#fixes .msg');
    return [at(score), at(document.getElementById('explain')), at(lines)];
  });
  expect(order[0]).toBeLessThan(order[1]);
  expect(order[1]).toBeLessThan(order[2]);
  await noOverflow(page);
}

test('a resolved ticket shows all five parts', async ({ page }) => {
  await open(page, { deal: ['T-007'] });
  await startShift(page, '3');
  await play(page);
  await expectPanel(page, 'T-007');
});

test('an escalated ticket shows all five parts', async ({ page }) => {
  await open(page, { deal: ['T-015'] });
  await startShift(page, '3');
  await play(page, { end: 'escalate' });
  await expectPanel(page, 'T-015');
});

test('a partly fixed ticket shows the panel too', async ({ page }) => {
  await open(page, { deal: ['T-037'] });
  await startShift(page, '3');
  await play(page, { end: 'partial' });
  await expectPanel(page, 'T-037');
});

test('the runbook link opens in a new tab and says so', async ({ page }) => {
  await open(page, { deal: ['T-007', 'T-011'] });
  await startShift(page, '3');
  for (const opts of [{}, { end: 'escalate' }]) {
    const link = page.locator('#fixes a.runbook');
    await play(page, opts);
    await expect(link).toHaveText('Read the runbook');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener');
    await expect(link).toHaveAttribute('href', /^https:\/\/github\.com\/MarkHawk\/identity-lab\/blob\/main\/.+/);
    await expect(page.locator('#fixes').getByText('(opens in a new tab)')).toBeVisible();
    await noOverflow(page);
    await page.click('#next');
  }
});
