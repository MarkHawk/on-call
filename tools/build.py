"""Assemble the play-test page: template + tickets.json + progression config + the evidence packs they use.

Usage: python3 tools/build.py tickets/tickets.json ../identity-lab/evidence-packs [--out PATH] [--progression PATH] [--explanations PATH]
Defaults: --out docs/index.html, --progression src/progression.json, --explanations src/explanations.json.
"""
import json, sys, pathlib
root = pathlib.Path(__file__).parent
args = sys.argv[1:]
def option(name, default):
    if name not in args: return default
    k = args.index(name)
    value = pathlib.Path(args[k + 1])
    del args[k:k + 2]
    return value
out = option("--out", root.parent / "docs" / "index.html")
progression_path = option("--progression", root.parent / "src" / "progression.json")
explanations_path = option("--explanations", root.parent / "src" / "explanations.json")
packs_dir = pathlib.Path(args[1])
tickets = json.load(open(args[0]))["tickets"]
progression = json.load(open(progression_path))
explanations = json.load(open(explanations_path))["packs"]
ids = sorted({t["pack"] for t in tickets})
packs = {"healthy": json.load(open(packs_dir / "packs/healthy.json"))}
answers = {}
problems = []
for i in ids:
    packs[i] = json.load(open(packs_dir / f"packs/{i}.json"))
    answers[i] = json.load(open(packs_dir / f"answers/{i}.json"))
for t in tickets:
    p = packs.get(t["pack"])
    if not p:
        problems.append(f"{t['id']}: no pack {t['pack']}"); continue
    texts = {(x["tool"], l["text"]) for x in p["tools"] for l in x["lines"]}
    alltext = [l["text"] for x in p["tools"] for l in x["lines"]]
    for e in t.get("evidence", []):
        if (e["tool"], e["text"]) not in texts and not any(e["text"].strip() in s for s in alltext):
            problems.append(f"{t['id']}: evidence not in pack: {e['tool']}: {e['text'][:80]}")
    kinds = [f["kind"] for f in t["fixes"]]
    if kinds.count("correct") != 1: problems.append(f"{t['id']}: {kinds.count('correct')} correct fixes")
    if kinds.count("trap") != 1: problems.append(f"{t['id']}: {kinds.count('trap')} trap fixes")
    if len(t.get("hints", [])) != 4: problems.append(f"{t['id']}: {len(t.get('hints', []))} hints")
    if t.get("difficulty") not in (1, 2, 3): problems.append(f"{t['id']}: difficulty {t.get('difficulty')!r}")
    if "\u2014" in json.dumps(t, ensure_ascii=False): problems.append(f"{t['id']}: em dash")

# Explanations: every pack needs all five fields, each non-empty.
EXPLANATION_FIELDS = ("what", "why_seen", "fix", "trap", "spot")
for p in ids:
    x = explanations.get(p)
    if not isinstance(x, dict):
        problems.append(f"pack {p}: no explanation"); continue
    for k in EXPLANATION_FIELDS:
        v = x.get(k)
        if not isinstance(v, str) or not v.strip(): problems.append(f"pack {p}: explanation field {k} missing or empty")
        elif "\u2014" in v: problems.append(f"pack {p}: explanation field {k} has an em dash")

# Progression: every pack in exactly one family, and every promotion reachable.
if "\u2014" in json.dumps(progression, ensure_ascii=False): problems.append("progression.json: em dash")
family_of = {}
for f in progression["families"]:
    for p in f["packs"]:
        if p not in ids: problems.append(f"family {f['id']}: unknown pack {p}")
        if p in family_of: problems.append(f"pack {p}: in two families ({family_of[p]}, {f['id']})")
        family_of.setdefault(p, f["id"])
for p in ids:
    if p not in family_of: problems.append(f"pack {p}: in no family")
packs_at = {d: {t["pack"] for t in tickets if t.get("difficulty") == d} for d in (1, 2, 3)}
counts = {
    "difficulty-1 tickets": sum(t.get("difficulty") == 1 for t in tickets),
    "difficulty-1 packs": len(packs_at[1]),
    "tickets at difficulty 1 or 2": sum(t.get("difficulty", 9) <= 2 for t in tickets),
    "packs with a difficulty-2 ticket": len(packs_at[2]),
    "packs with a difficulty-3 ticket": len(packs_at[3]),
    "packs": len(ids),
}
expected = {"difficulty-1 tickets": 11, "difficulty-1 packs": 10, "tickets at difficulty 1 or 2": 40,
            "packs with a difficulty-2 ticket": 23, "packs with a difficulty-3 ticket": 12, "packs": 28}
for k, v in expected.items():
    if counts[k] != v: problems.append(f"{k}: {counts[k]}, spec says {v}")
ranks = progression["ranks"]
for prev, r in zip(ranks, ranks[1:]):
    # Requirements must be met with tickets unlocked at the previous rank.
    unlocked = {t["pack"] for t in tickets if t.get("difficulty", 9) <= prev["maxDifficulty"]}
    req = r["requirements"]
    if req.get("resolvedPacks", 0) > len(unlocked):
        problems.append(f"{r['id']}: needs {req['resolvedPacks']} packs, {len(unlocked)} unlocked")
    for key in ("resolvedPacksByDifficulty", "masteredPacksByDifficulty"):
        for d, n in req.get(key, {}).items():
            have = len(packs_at[int(d)]) if int(d) <= prev["maxDifficulty"] else 0
            if n > have: problems.append(f"{r['id']}: {key}[{d}] needs {n}, {have} available")
    if req.get("masteredPacksPerFamily"):
        for f in progression["families"]:
            if not unlocked & set(f["packs"]): problems.append(f"{r['id']}: family {f['id']} has no unlocked pack")

print(f"{len(tickets)} tickets, {len(ids)} packs, {len(progression['families'])} families")
print(", ".join(f"{k}: {v}" for k, v in counts.items()))
if problems:
    print("\n".join(problems), file=sys.stderr)
    print(f"checks: {len(problems)} problem(s), {out} not written", file=sys.stderr)
    sys.exit(1)
data = json.dumps({"tickets": tickets, "packs": packs, "answers": answers, "progression": progression,
                   "explanations": {p: {k: explanations[p][k] for k in EXPLANATION_FIELDS} for p in ids}},
                  ensure_ascii=False).replace("</", "<\\/")
html = (root.parent / "src" / "game.html").read_text().replace("__DATA__", data)
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(html)
print(f"wrote {out}, {len(html)//1024} KB")
print("checks: no problems")
