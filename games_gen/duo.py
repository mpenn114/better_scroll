"""Duo: 6x6 binary grid, three of each per line, no triples, =/x edges."""
from itertools import product

from .rng import rng_for

LINES = [[r * 6 + c for c in range(6)] for r in range(6)] + [[r * 6 + c for r in range(6)] for c in range(6)]
PATTERNS = [p for p in product((0, 1), repeat=6)
            if sum(p) == 3 and not any(p[i] == p[i + 1] == p[i + 2] for i in range(4))]
ADJ = [(c, c + 1) for c in range(36) if c % 6 < 5] + [(c, c + 6) for c in range(30)]


def deduce(givens, edges):
    """Pure deduction: intersect, per row/column, every legal pattern consistent with
    the filled cells and the edges inside that line, and apply edges crossing lines.
    Returns the grid (None where undetermined), or None on contradiction."""
    g = list(givens)
    inline = []
    for line in LINES:
        pos = {c: i for i, c in enumerate(line)}
        es = [(pos[a], pos[b], rel) for a, b, rel in edges if a in pos and b in pos]
        inline.append([p for p in PATTERNS if all((p[i] == p[j]) == (rel == "=") for i, j, rel in es)])
    changed = True
    while changed:
        changed = False
        for line, pats in zip(LINES, inline):
            fit = [p for p in pats if all(g[c] is None or g[c] == v for c, v in zip(line, p))]
            if not fit:
                return None
            for i, c in enumerate(line):
                if g[c] is None and all(p[i] == fit[0][i] for p in fit):
                    g[c] = fit[0][i]
                    changed = True
    return g


def _random_solution(r):
    g = []

    def go():
        i = len(g)
        if i == 36:
            return True
        row, col = divmod(i, 6)
        for v in r.sample((0, 1), 2):
            if col >= 2 and g[i - 1] == v == g[i - 2]:
                continue
            if row >= 2 and g[i - 6] == v == g[i - 12]:
                continue
            if g[i - col:i].count(v) >= 3 or g[col:i:6].count(v) >= 3:
                continue
            g.append(v)
            if go():
                return True
            g.pop()
        return False

    go()
    return g


def generate(date: str) -> dict:
    r = rng_for("duo", date)
    while True:
        sol = _random_solution(r)
        cand_edges = [(a, b, "=" if sol[a] == sol[b] else "x") for a, b in r.sample(ADJ, 14)]
        givens = r.sample(range(36), 14)
        clues = [("g", c) for c in givens] + [("e", e) for e in cand_edges]

        def build(cl):
            gv = [None] * 36
            for kind, v in cl:
                if kind == "g":
                    gv[v] = sol[v]
            return gv, [v for kind, v in cl if kind == "e"]

        if deduce(*build(clues)) != sol:
            continue
        r.shuffle(clues)
        for clue in list(clues):
            trial = [x for x in clues if x != clue]
            if deduce(*build(trial)) == sol:
                clues = trial
        gv, es = build(clues)
        ng = sum(v is not None for v in gv)
        if 2 <= ng <= 10 and 3 <= len(es) <= 10:
            return {"n": 6, "givens": gv,
                    "edges": [{"a": a, "b": b, "rel": rel} for a, b, rel in sorted(es)],
                    "solution": sol}
