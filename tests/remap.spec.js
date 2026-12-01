// tools/remap.py: re-anchoring tickets to rebuilt evidence packs.
const { test, expect } = require('@playwright/test');
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ROOT } = require('./helpers');

const PACKS = process.env.ONCALL_PACKS || path.join(ROOT, '..', 'identity-lab', 'evidence-packs');

function remap(ticketsJson) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oncall-remap-'));
  const file = path.join(dir, 'tickets.json');
  fs.writeFileSync(file, ticketsJson);
  const r = spawnSync('python3', ['tools/remap.py', file, PACKS], { cwd: ROOT, encoding: 'utf8' });
  return { status: r.status, output: r.stdout + r.stderr, after: JSON.parse(fs.readFileSync(file, 'utf8')) };
}

const lines = (d, id, tool) => d.tickets.find((t) => t.id === id).evidence.filter((e) => e.tool === tool).map((e) => e.text);

test.describe('remap (desktop project only)', () => {
  test('the current tickets are already anchored: nothing changes, exit 0', () => {
    const now = fs.readFileSync(path.join(ROOT, 'tickets', 'tickets.json'), 'utf8');
    const r = remap(now);
    expect(r.output).toContain('re-anchored 0');
    expect(r.output).toContain('0 for review, 0 warning(s)');
    expect(r.status).toBe(0);
    expect(r.after).toEqual(JSON.parse(now));
  });

  // The tickets as they were before the 2026-12-01 pack rebuild (the commit
  // before 83ef88d). A remap that ignored every digit had matched T-041/T-042's
  // 504 on :8185 to a background user's 302 on :8187, and paired T-005/T-006's
  // BIND and its err=49 RESULT from two different connections.
  test('the tickets from before the rebuild: ambiguous lines are listed, not rewritten', () => {
    const before = execFileSync('git', ['show', '83ef88d^:tickets/tickets.json'], { cwd: ROOT, encoding: 'utf8' });
    const old = JSON.parse(before);
    const current = JSON.parse(fs.readFileSync(path.join(ROOT, 'tickets', 'tickets.json'), 'utf8'));
    const r = remap(before);
    expect(r.status).toBe(1);
    for (const id of ['T-005', 'T-006']) {
      // two failed binds in the pack: which one is a choice for a person
      expect(r.output).toMatch(new RegExp(`REVIEW ${id} logs-ldap: 2 lines are equal once masked`));
      expect(lines(r.after, id, 'logs-ldap')).toEqual(lines(old, id, 'logs-ldap'));
    }
    for (const id of ['T-041', 'T-042']) {
      // status code and port must match: only alice's 504 on :8185 can, and it does
      const got = lines(r.after, id, 'logs-proxy');
      expect(got.some((l) => l.includes('host=lab.example:8187'))).toBe(false);
      expect(got).toEqual(lines(current, id, 'logs-proxy'));
    }
    // T-042's hint quotes an upstream_time that changed: listed, never rewritten
    expect(r.output).toMatch(/REVIEW T-042 hint “…” fragment: not in the pack/);
    expect(r.after.tickets.find((t) => t.id === 'T-042').hints)
      .toEqual(old.tickets.find((t) => t.id === 'T-042').hints);
  });
});
