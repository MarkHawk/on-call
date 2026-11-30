# On Call

A browser game that trains IT support engineers on identity and login problems. You get a vague ticket from a user at a fictional company, Northgate Supplies, investigate with real tools, take hints if you need them, choose a fix and explain the root cause.

Every tool output in the game is real: it was captured from [identity-lab](https://github.com/MarkHawk/identity-lab) while that fault was live, then redacted. Ticket text is written for the game.

- 56 tickets covering 28 faults: SAML, OIDC, LDAP, RADIUS and MFA, reverse and egress proxies, and browser cookie problems.
- Play: open `docs/index.html` in a browser, or the GitHub Pages site once published.

## How it's built

- `src/game.html`: the game page (HTML, CSS and JavaScript in one file), with a `__DATA__` placeholder.
- `tickets/tickets.json`: the tickets (format `oncall-tickets/1`).
- `tools/build.py`: checks every ticket against its evidence pack (every quoted evidence line must exist in the pack, exactly one correct fix and one trap, four hints, no em dashes) and writes `docs/index.html`.
- `tools/remap.py`: after identity-lab's evidence packs are rebuilt, re-anchors each ticket's evidence lines to the new captures and reports anything it can't match.

```
python3 tools/build.py tickets/tickets.json ../identity-lab/evidence-packs
```

The build exits with status 1 if any check fails, and leaves `docs/index.html` untouched, so it can be used as a check in scripts or CI.

## Publishing

The site is served by GitHub Pages from the `main` branch, `/docs` folder. `docs/.nojekyll` stops GitHub processing the page with Jekyll.

Built with AI-assisted tooling (Claude Code and Claude).
