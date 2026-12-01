// tools/build.py: family mapping and difficulty checks.
const { test, expect } = require('@playwright/test');
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ROOT, CONFIG } = require('./helpers');

const PACKS = process.env.ONCALL_PACKS || path.join(ROOT, '..', 'identity-lab', 'evidence-packs');

function build(progression) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oncall-build-'));
  const cfg = path.join(dir, 'progression.json');
  const out = path.join(dir, 'out.html');
  fs.writeFileSync(cfg, JSON.stringify(progression));
  const r = spawnSync('python3', ['tools/build.py', 'tickets/tickets.json', PACKS, '--out', out, '--progression', cfg],
    { cwd: ROOT, encoding: 'utf8' });
  return { status: r.status, output: r.stdout + r.stderr, written: fs.existsSync(out) };
}

test.describe('build checks (desktop project only)', () => {
  test('the shipped config passes and reports the spec counts', () => {
    const r = build(CONFIG);
    expect(r.status).toBe(0);
    expect(r.written).toBe(true);
    expect(r.output).toContain('difficulty-1 tickets: 11, difficulty-1 packs: 10, tickets at difficulty 1 or 2: 40');
    expect(r.output).toContain('packs with a difficulty-2 ticket: 23, packs with a difficulty-3 ticket: 12, packs: 28');
  });

  test('a pack in two families fails and writes nothing', () => {
    const c = structuredClone(CONFIG);
    c.families[0].packs.push(c.families[1].packs[0]);
    const r = build(c);
    expect(r.status).toBe(1);
    expect(r.written).toBe(false);
    expect(r.output).toMatch(/in two families/);
  });

  test('a pack in no family fails and writes nothing', () => {
    const c = structuredClone(CONFIG);
    c.families[2].packs = [];
    const r = build(c);
    expect(r.status).toBe(1);
    expect(r.written).toBe(false);
    expect(r.output).toMatch(/case-2dc411: in no family/);
  });

  test('an unreachable promotion fails', () => {
    const c = structuredClone(CONFIG);
    c.ranks[1].requirements.resolvedPacksByDifficulty['1'] = 11;
    const r = build(c);
    expect(r.status).toBe(1);
    expect(r.output).toMatch(/tier2: resolvedPacksByDifficulty\[1\] needs 11, 10 available/);
  });
});

test.describe('explanation checks (desktop project only)', () => {
  const EXPLANATIONS = require('../src/explanations.json');

  function buildWith(explanations) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oncall-build-'));
    const file = path.join(dir, 'explanations.json');
    const out = path.join(dir, 'out.html');
    fs.writeFileSync(file, JSON.stringify(explanations));
    const r = spawnSync('python3', ['tools/build.py', 'tickets/tickets.json', PACKS, '--out', out, '--explanations', file],
      { cwd: ROOT, encoding: 'utf8' });
    return { status: r.status, output: r.stdout + r.stderr, written: fs.existsSync(out) };
  }

  test('a pack with no explanation fails and writes nothing', () => {
    const e = structuredClone(EXPLANATIONS);
    delete e.packs['case-5a541e'];
    const r = buildWith(e);
    expect(r.status).toBe(1);
    expect(r.written).toBe(false);
    expect(r.output).toContain('pack case-5a541e: no explanation');
  });

  test('an empty or missing explanation field fails and writes nothing', () => {
    const e = structuredClone(EXPLANATIONS);
    e.packs['case-6e269c'].trap = '  ';
    delete e.packs['case-2dc411'].spot;
    const r = buildWith(e);
    expect(r.status).toBe(1);
    expect(r.written).toBe(false);
    expect(r.output).toContain('pack case-6e269c: explanation field trap missing or empty');
    expect(r.output).toContain('pack case-2dc411: explanation field spot missing or empty');
  });
});
