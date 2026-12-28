"""Mini sudoku 6x6 (2x3 boxes), solvable with naked and hidden singles."""
from .rng import rng_for

UNITS = ([[r * 6 + c for c in range(6)] for r in range(6)]
         + [[r * 6 + c for r in range(6)] for c in range(6)]
         + [[(br + r) * 6 + bc + c for r in range(2) for c in range(3)]
            for br in (0, 2, 4) for bc in (0, 3)])
PEERS = [sorted({c for u in UNITS if i in u for c in u} - {i}) for i in range(36)]


def singles(givens):
    g = list(givens)
    while True:
        cand = {i: {1, 2, 3, 4, 5, 6} - {g[p] for p in PEERS[i]} for i in range(36) if g[i] is None}
        found = {i: min(s) for i, s in cand.items() if len(s) == 1}
        for u in UNITS:
            for v in range(1, 7):
                where = [i for i in u if i in cand and v in cand[i]]
                if len(where) == 1:
                    found[where[0]] = v
        if not found:
            return g
        i = min(found)
        g[i] = found[i]


def _random_solution(r):
    g = [None] * 36

    def go(i):
        if i == 36:
            return True
        for v in r.sample(range(1, 7), 6):
            if all(g[p] != v for p in PEERS[i]):
                g[i] = v
                if go(i + 1):
                    return True
                g[i] = None
        return False

    go(0)
    return g


def generate(date: str) -> dict:
    r = rng_for("sudoku", date)
    sol = _random_solution(r)
    g = list(sol)
    target = r.randint(11, 15)
    for i in r.sample(range(36), 36):
        if sum(v is not None for v in g) <= target:
            break
        keep, g[i] = g[i], None
        if singles(g) != sol:
            g[i] = keep
    return {"givens": g, "solution": sol}
