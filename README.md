# On Call

[![Play On Call](https://img.shields.io/badge/▶_Play_On_Call-no_setup-2ea44f?style=for-the-badge)](https://markhawk.github.io/on-call/)

[identity-lab](https://github.com/MarkHawk/identity-lab) is a real Docker lab of login faults, but learning its tools from scratch is hard work. On Call turns it into a game: one ticket, real captured evidence, and hints when you're stuck.

It shows troubleshooting of SSO, MFA, LDAP, RADIUS and proxy faults, built on validated evidence packs and tested with Playwright at phone and desktop widths.

A browser game that trains IT support engineers on identity and login problems. You get a vague ticket from a user at a fictional company, Northgate Supplies, investigate with real tools, take hints if you need them, choose a fix and explain the root cause.

Every tool output in the game is real: it was captured from [identity-lab](https://github.com/MarkHawk/identity-lab) while that fault was live, then redacted. Ticket text is written for the game.

- 56 tickets covering 28 faults: SAML, OIDC, LDAP, RADIUS and MFA, reverse and egress proxies, and browser cookie problems.
- Career progression (`progression-spec.md`): four ranks from Identity Support Analyst to Identity Incident Lead, unlocking harder tickets as you resolve and master distinct faults. Includes weak spots by fault family, refresher shifts, a 22:00 briefing and a 06:00 handover report. Progress is saved in the browser's localStorage (`oncall.progress.v1`). If storage is blocked, it's kept only for the session.

[![On Call mid-investigation at desktop width: ticket T-011, a Staff Portal user reporting an expired certificate, with one question asked and the Trusted keys and certificates tool open, its output showing the pinned IdP signing certificate expired 17 seconds before the login](docs/screenshot.png)](https://markhawk.github.io/on-call/)

## Why I built this

identity-lab reproduces real login failures, but as a learning tool it asks a lot: you need to know which of two dozen tools to reach for and how to read their output before you can get anywhere. In real support work, problems arrive as vague reports from users, not as named faults. On Call keeps the lab's real evidence and wraps it in that experience: a ticket, a toolbox, hints when you're stuck, and a fix to choose, including the risky shortcuts real engineers are tempted by. The goal is to practise the reasoning, not memorise the tools.

## Development

To play a local build, open `docs/index.html` in a browser: it's one self-contained file.

### How it's built

- `src/game.html`: the game page (HTML, CSS and JavaScript in one file), with a `__DATA__` placeholder.
- `tickets/tickets.json`: the tickets (format `oncall-tickets/1`).
- `src/progression.json`: ranks, mastery rules, fault families, weak-spot weights, scoring and messages, taken from section 8 of the spec.
- `src/explanations.json`: one plain-English explanation per fault (what broke, why the user saw it, the fix, why the trap is wrong, how to spot it next time), shown on the result screen. The build fails if any fault has no explanation or an empty field.
- `tools/build.py`: checks every ticket against its evidence pack (every quoted evidence line must exist in the pack, exactly one correct fix and one trap, four hints, no em dashes). It also checks the progression config: every pack must be in exactly one family, difficulty counts must match the spec, and every promotion must be reachable with the tickets unlocked at the rank before it. The build fails if any fault has no explanation or an empty explanation field. Then it writes `docs/index.html` with the tickets, packs, progression config and explanations embedded.
- `tools/remap.py`: after identity-lab's evidence packs are rebuilt, re-anchors each ticket's evidence lines and the hints that quote a pack line to the new captures. A line is matched only when it is equal once the numbers that change between builds are masked (times, durations, sizes, pids, thread and connection ids); status codes, ports, usernames and paths must match exactly. Confident matches are written; anything else is listed for review with its best candidate and score, and the tool exits 1. It also warns when lines that shared a connection or session no longer do.

```
python3 tools/build.py tickets/tickets.json ../identity-lab/evidence-packs
```

The build exits with status 1 if any check fails, and leaves `docs/index.html` untouched, so it can be used as a check in scripts or CI. `--out PATH` writes somewhere else, and `--progression PATH` uses a different config.

### Running tests

The tests are headless-browser tests with [Playwright](https://playwright.dev), under `tests/`. They need Node.js, Python 3 and identity-lab's evidence packs (by default `../identity-lab/evidence-packs`; set `ONCALL_PACKS` to use another path).

```
npm ci
npx playwright install chromium
npm test
```

`npm test` builds the game into `tests/.build/game.html` (ignored by git) and runs every test twice: once at phone width (390px) and once at desktop width. Every screen is checked for content spilling sideways. The tests cover the acceptance criteria in section 9 of the spec, the build checks, storage being blocked, and a full five-ticket shift at each rank.

| Acceptance criterion | Test file |
| --- | --- |
| New players see only difficulty 1 | `queue.spec.js` |
| Duplicate variants count once per applicable difficulty | `promotion.spec.js` |
| Repeating an easy ticket cannot farm promotions | `promotion.spec.js` |
| Two hints prevent mastery but not resolution | `record.spec.js` |
| Promotion occurs at shift end (including End shift) | `promotion.spec.js` |
| Ranks survive poor performance | `promotion.spec.js` |
| Rolling weakness decreases with improved attempts | `record.spec.js` |
| Refresh retains completed progress | `record.spec.js` |
| Traps: larger penalty, no time bonus, grade cap B | `scoring.spec.js` |
| Incident Lead retains all tickets | `queue.spec.js`, `promotion.spec.js` |

`playtest.spec.js` covers the play-test fixes: on narrow screens an opened tool's output scrolls into view with its heading focused, ending a shift with nothing finished still shows the handover (resolved, open and untouched tickets) and counts as a shift, and tool names in hints open that tool.

For tests, `game.html?deal=T-007,T-011` deals exactly those tickets, but only ones already unlocked at the player's rank.

## Publishing

The site is served by GitHub Pages from the `main` branch, `/docs` folder. `docs/.nojekyll` stops GitHub processing the page with Jekyll.

Built with AI-assisted tooling (Claude Code and Claude).
