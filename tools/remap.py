"""Re-anchor ticket evidence and hint lines to rebuilt evidence packs.

Usage: python3 tools/remap.py tickets/tickets.json ../identity-lab/evidence-packs

A line that is no longer in its pack is matched to a line of the same tool
that is equal once the numbers that change between builds are masked:
timestamps, durations, sizes, pids, thread, connection and request numbers,
and the <id-N> placeholders (VOLATILE, below). Everything else must match
exactly: status codes, ports, usernames, paths, wording.

- One candidate: the match is confident and is written.
- None, or several (the same event twice, such as two failed binds): the
  line is left as it is and listed for review, with its best candidate by
  similarity and that candidate's score.
- Lines of one ticket that shared a connection or session (conn=, <id-N>,
  nginx *N) must still share one after matching; if not, a warning, and
  nothing in that ticket is written.

Hints are checked too: each "…" fragment must be in the pack (listed for
review if not; never rewritten), and a hint that quotes a whole line in
straight quotes (tool: "line" prose) is matched like an evidence line, with
any connection number its prose repeats updated to match.

Exit status 0 when every line is in its pack (after writing the confident
matches), 1 when anything is left for review or warned about.
"""
import difflib
import json
import pathlib
import re
import sys

# Numbers that change between builds of the same pack, and mean nothing there.
VOLATILE = [
    r"\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?(?:Z|[+-]\d{2}:?\d{2})?",   # ISO 8601
    r"\d{4}/\d{2}/\d{2} \d{2}:\d{2}:\d{2}",                                         # nginx, Squid
    r"\d{2}/[A-Z][a-z]{2}/\d{4}:\d{2}:\d{2}:\d{2} [+-]\d{4}",                       # access log time
    r"(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) )?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) [ \d]?\d \d{2}:\d{2}:\d{2}(?: (?:GMT|UTC))?(?: \d{4})?(?: GMT)?",
    r"\b[0-9a-f]{8}\.[0-9a-f]{8}\b",                                                # slapd's hex time
    r"\b20\d{12}Z?\b",                                                              # generalised time
    r"(?<![\w.])1[5-9]\d{8}(?:\d{3})?(?:\.\d+)?(?![\w])",                           # epoch s and ms
    r"\b0x[0-9a-f]{6,}\b",                                                          # thread addresses
    r"<id-\d+>",                                                                    # per-pack id placeholders
    r"\bconn=?\d+", r"\bop=\d+", r"\bfd=\d+",                                       # slapd, Squid connections
    r"\b\d+#\d+(?=: )", r"(?<=: )\*\d+",                                                 # nginx pid#tid: *conn
    r"\((?:executor-thread|kc-[a-z-]+?)(?:-\d+)+\)",                                # Keycloak threads
    r"^\S+ \[[^\]]+\] \[\d+\]",                                                     # gunicorn [pid]
    r"(?<= : )\w+: \(\d+\)",                                                        # FreeRADIUS (request)
    r"/tmp/\w+/\d{10}",                                                             # nginx temporary files
    r"\b(?:request_time|upstream_time|qtime|etime|elapsed|excess:?)[= ][\d.:s-]+",  # durations
    r"(?<=\" [1-5]\d\d )\d+", r"(?<=/[1-5]\d\d )\d+(?= [A-Z]+ )",                   # sizes after a status
    r"(?<=<v>) +\d+(?= [\d.]+ [A-Z_]+/\d{3})",                                      # Squid elapsed ms
    r"\b(?:Up|Exited) (?:About )?(?:an?|\d+) \w+",                                  # container uptime
    r"\b\d+ s \(-?[\d.]+ d\)", r"offset [+-]\d+ s", r"\b-?\d+ s from the login",    # relative times
]
VOLATILE_RES = [re.compile(v, re.M) for v in VOLATILE]
# What links lines of one ticket: the same connection or session.
SHARED_RE = re.compile(r"\bconn=\d+|\bconn\d+|<id-\d+>|(?<=: )\*\d+")


def mask(s):
    for rx in VOLATILE_RES:
        s = rx.sub("<v>", s)
    return s


def score(a, b):
    return round(difflib.SequenceMatcher(None, a, b).ratio(), 2)


def resolve(old, lines):
    """(new line, None) when confident, else (None, (best candidate, score, why))."""
    if old in lines:
        return old, None
    m = mask(old)
    cands = [ln for ln in lines if mask(ln) == m]
    if len(cands) == 1:
        return cands[0], None
    pool = cands or lines
    best = max(pool, key=lambda ln: score(old, ln), default="")
    why = ("no line is equal once build-varying numbers are masked" if not cands
           else f"{len(cands)} lines are equal once masked: which one is a choice")
    return None, (best, score(old, best), why)


def links(pairs):
    """Shared ids, old -> new, must stay one-to-one across a ticket's lines."""
    fwd, back, bad = {}, {}, []
    for old, new in pairs:
        for o, n in zip(SHARED_RE.findall(old), SHARED_RE.findall(new)):
            if fwd.setdefault(o, n) != n:
                bad.append(f"{o} now matches both {fwd[o]} and {n}")
            elif back.setdefault(n, o) != o:
                bad.append(f"{back[n]} and {o} now both match {n}")
    return bad


def main(tickets_path, packs_dir):
    packs = pathlib.Path(packs_dir) / "packs"
    d = json.load(open(tickets_path))
    cache, review, warns, written = {}, [], [], 0

    def pack(i):
        if i not in cache:
            cache[i] = json.load(open(packs / f"{i}.json"))
        return cache[i]

    for t in d["tickets"]:
        by_tool = {}
        for x in pack(t["pack"])["tools"]:
            by_tool.setdefault(x["tool"], []).extend(ln["text"] for ln in x["lines"])
        alltext = "\n".join(ln for v in by_tool.values() for ln in v)
        updates, pairs = [], []

        for e in t["evidence"]:
            new, why = resolve(e["text"], by_tool.get(e["tool"], []))
            if why:
                review.append((t["id"], e["tool"], e["text"], *why))
                continue
            pairs.append((e["text"], new))
            if new != e["text"]:
                updates.append((e, "text", new))

        for i, h in enumerate(t["hints"]):
            for frag in re.findall(r"“(.+?)”", h):
                f = frag.replace('\\"', '"')
                if f not in alltext:
                    review.append((t["id"], "hint “…” fragment", f, "", 0, "not in the pack"))
            m = re.match(r'^([a-z-]+): "(.*)$', h, re.S)
            if not m:
                continue
            tool, rest = m.groups()
            lines = by_tool.get(tool, [])
            if any(rest.startswith(ln + '"') for ln in lines):
                continue
            # The quoted line ends at a '" ' before the prose (it may hold quotes itself).
            ends = [k for k in range(len(rest)) if rest.startswith('" ', k)] + ([len(rest) - 1] if rest.endswith('"') else [])
            for k in ends:
                new, _ = resolve(rest[:k], lines)
                if new:
                    old, prose = rest[:k], rest[k:]
                    for o, n in zip(SHARED_RE.findall(old), SHARED_RE.findall(new)):
                        prose = re.sub(re.escape(o) + r"(?!\d)", n, prose)
                    pairs.append((old, new))
                    updates.append((t["hints"], i, f'{tool}: "{new}{prose}'))
                    break
            else:
                old = rest[:ends[0]] if ends else rest
                _, why = resolve(old, lines)
                review.append((t["id"], f"hint ({tool}, quoted line)", old, *why))

        bad = links(pairs)
        if bad:
            warns.extend((t["id"], b) for b in bad)
            continue
        for obj, key, val in updates:
            obj[key] = val
            written += 1

    json.dump(d, open(tickets_path, "w"), ensure_ascii=False, indent=1)
    print(f"re-anchored {written}")
    for tid, b in warns:
        print(f"WARN {tid}: lines that shared a connection or session no longer do ({b}); nothing in {tid} written")
    for tid, what, old, best, sc, why in review:
        print(f"REVIEW {tid} {what}: {why}\n  old:  {old[:200]}\n  best: {best[:200]} (score {sc})")
    print(f"{len(review)} for review, {len(warns)} warning(s)")
    return 1 if review or warns else 0


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(*sys.argv[1:]))
