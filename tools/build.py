"""Assemble the play-test page: template + tickets.json + the evidence packs they use."""
import json, sys, pathlib
root = pathlib.Path(__file__).parent
packs_dir = pathlib.Path(sys.argv[2])
tickets = json.load(open(sys.argv[1]))["tickets"]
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
    if "\u2014" in json.dumps(t, ensure_ascii=False): problems.append(f"{t['id']}: em dash")
if problems:
    print(f"{len(tickets)} tickets, {len(ids)} packs", file=sys.stderr)
    print("\n".join(problems), file=sys.stderr)
    print(f"checks: {len(problems)} problem(s), docs/index.html not written", file=sys.stderr)
    sys.exit(1)
data = json.dumps({"tickets": tickets, "packs": packs, "answers": answers}, ensure_ascii=False).replace("</", "<\\/")
html = (root.parent / "src" / "game.html").read_text().replace("__DATA__", data)
(root.parent / "docs" / "index.html").write_text(html)
print(f"{len(tickets)} tickets, {len(ids)} packs, {len(html)//1024} KB")
print("checks: no problems")
