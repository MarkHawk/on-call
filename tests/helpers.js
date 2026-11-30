// Shared helpers: open the built page, seed or read saved progress, and play tickets through the UI.
const path = require('path');
const { expect } = require('@playwright/test');

const ROOT = path.join(__dirname, '..');
const URL = 'file://' + path.join(__dirname, '.build', 'game.html');
const TICKETS = require('../tickets/tickets.json').tickets;
const CONFIG = require('../src/progression.json');
const BY_ID = Object.fromEntries(TICKETS.map((t) => [t.id, t]));
const KEY = CONFIG.storageKey;

/** A saved-progress object. resolved/mastered are ticket IDs; mastered implies resolved. */
function progress({ rank = 'tier1', resolved = [], mastered = [], history = {}, shifts = 0 } = {}) {
  const ticketStats = {};
  for (const id of [...resolved, ...mastered]) ticketStats[id] = { attempts: 1, resolved: true, mastered: mastered.includes(id) };
  return { version: 1, highestRank: rank, shiftsCompleted: shifts, ticketStats, familyHistory: history, bestScores: {}, lastShift: null };
}

/** Open the game. Optional: saved progress, raw stored string, blocked storage, forced deal (?deal=). */
async function open(page, { saved, raw, blockStorage, deal } = {}) {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  if (blockStorage) {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
    });
  }
  const url = URL + (deal ? '?deal=' + deal.join(',') : '');
  if (saved !== undefined || raw !== undefined) {
    await page.goto(url);
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, raw !== undefined ? raw : JSON.stringify(saved)]);
  }
  await page.goto(url);
}

const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);

/** Choose a shift length on the start screen, start it and get past the briefing if there is one. */
async function startShift(page, len = '3') {
  await page.click(`.opt[data-len="${len}"]`);
  await page.click('#go');
  if (await page.locator('#brief').isVisible()) await page.click('#takefirst');
  await expect(page.locator('#play')).toBeVisible();
}

const currentId = (page) => page.locator('#play').getAttribute('data-ticket');

/**
 * Play the current ticket. mistakes: fix kinds to pick first ('wrong', 'collateral', 'trap').
 * end: 'correct', 'partial' or 'escalate'. pm: answer the postmortem correctly.
 */
async function play(page, { hints = 0, mistakes = [], end = 'correct', pm = true } = {}) {
  const t = BY_ID[await currentId(page)];
  for (let k = 0; k < hints; k++) await page.click(`[data-hint="${k}"]`);
  for (const kind of mistakes) {
    const i = t.fixes.findIndex((f) => f.kind === kind);
    if (i < 0) throw new Error(`${t.id} has no ${kind} fix`);
    await page.click(`[data-fix="${i}"]`);
  }
  if (end === 'escalate') {
    await page.click('#escalate');
  } else {
    const i = t.fixes.findIndex((f) => f.kind === end);
    if (i < 0) throw new Error(`${t.id} has no ${end} fix`);
    await page.click(`[data-fix="${i}"]`);
    const a = t.postmortem.answer;
    await page.click(`[data-rc="${pm ? a : (a + 1) % t.postmortem.options.length}"]`);
  }
  await expect(page.locator('#next')).toBeVisible();
  return t;
}

/** Fail if the page scrolls sideways or any visible element pokes past the viewport or its card (phone-width check). */
async function noOverflow(page) {
  const [sw, cw, wide] = await page.evaluate(() => {
    const cw = document.documentElement.clientWidth;
    const wide = [...document.querySelectorAll('body *')].filter((el) => {
      const r = el.getBoundingClientRect();
      const card = el.parentElement && el.parentElement.closest('.card');
      const limit = card ? card.getBoundingClientRect().right - parseFloat(getComputedStyle(card).paddingRight) : cw;
      const spills = el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'visible';
      return r.width > 0 && (r.right > limit + 1 || spills) && !el.closest('[hidden]');
    }).map((el) => el.tagName + (el.id ? '#' + el.id : '') + '.' + el.className + ': ' + (el.textContent || '').slice(0, 40));
    return [document.documentElement.scrollWidth, cw, wide];
  });
  expect(sw, 'page wider than the viewport').toBeLessThanOrEqual(cw);
  expect(wide, 'elements past the right edge of the page or their card').toEqual([]);
}

module.exports = { ROOT, URL, TICKETS, CONFIG, BY_ID, KEY, progress, open, stored, startShift, currentId, play, noOverflow };
