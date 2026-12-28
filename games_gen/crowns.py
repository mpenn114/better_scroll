"""Crowns: one crown per row, column and region; no two touching."""
import datetime as dt

from .rng import rng_for


def size_for(date: str) -> int:
    wd = dt.date.fromisoformat(date).weekday()
    return 7 if wd == 0 else 9 if wd >= 5 else 8


def neighbours(c: int, n: int):
    r, k = divmod(c, n)
    if r:
        yield c - n
    if r < n - 1:
        yield c + n
    if k:
        yield c - 1
    if k < n - 1:
        yield c + 1


def solve(n: int, regions, limit: int = 2):
    """Return up to `limit` solutions (column by row)."""
    out, cols = [], []

    def go(r, used_c, used_r, prev):
        if r == n:
            out.append(cols.copy())
            return len(out) >= limit
        for c in range(n):
            g = regions[r * n + c]
            if used_c >> c & 1 or used_r >> g & 1 or (prev >= 0 and abs(c - prev) < 2):
                continue
            cols.append(c)
            stop = go(r + 1, used_c | 1 << c, used_r | 1 << g, c)
            cols.pop()
            if stop:
                return True
        return False

    go(0, 0, 0, -1)
    return out


def connected(cells: set, n: int) -> bool:
    start = next(iter(cells))
    seen, stack = {start}, [start]
    while stack:
        for d in neighbours(stack.pop(), n):
            if d in cells and d not in seen:
                seen.add(d)
                stack.append(d)
    return len(seen) == len(cells)


def _placement(n, r):
    while True:
        cols = list(range(n))
        r.shuffle(cols)
        if all(abs(a - b) > 1 for a, b in zip(cols, cols[1:])):
            return cols


def _grow(n, sol, r):
    regions = [-1] * (n * n)
    for row, c in enumerate(sol):
        regions[row * n + c] = row
    weight = [r.uniform(0.35, 1.6) for _ in range(n)]
    left = n * n - n
    while left:
        frontier = [(c, regions[d]) for c in range(n * n) if regions[c] < 0
                    for d in neighbours(c, n) if regions[d] >= 0]
        c, g = r.choices(frontier, weights=[weight[g] for _, g in frontier])[0]
        regions[c] = g
        left -= 1
    return regions


def _good_shape(n, regions):
    sizes = sorted(regions.count(g) for g in range(n))
    return sum(s == 1 for s in sizes) <= 1 and sum(s <= 2 for s in sizes) <= 2 and sizes[-1] <= 2.6 * n and sizes[n // 2] >= 4


def generate(date: str) -> dict:
    r = rng_for("crowns", date)
    n = size_for(date)
    while True:
        sol = _placement(n, r)
        regions = _grow(n, sol, r)
        crowns = {row * n + c for row, c in enumerate(sol)}
        for _ in range(120):
            sols = solve(n, regions)
            if len(sols) == 1:
                break
            alt = next(s for s in sols if s != sol)
            # Move one of the alternative's (non-solution) crown cells into a
            # neighbouring region: that kills `alt` and keeps our solution.
            moves = []
            for row, c in enumerate(alt):
                x = row * n + c
                if x in crowns:
                    continue
                old = regions[x]
                rest = {i for i in range(n * n) if regions[i] == old and i != x}
                if rest and connected(rest, n):
                    moves += [(x, regions[d]) for d in neighbours(x, n) if regions[d] != old]
            if not moves:
                break
            x, g = r.choice(moves)
            regions[x] = g
        if solve(n, regions) == [sol] and _good_shape(n, regions):
            # relabel in reading order so ids carry no information about rows
            order = list(dict.fromkeys(regions))
            r.shuffle(order)
            return {"n": n, "regions": [order.index(g) for g in regions], "solution": sol}
