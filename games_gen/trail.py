"""Trail: one path through every cell, visiting numbers in order; walls block."""
import datetime as dt

from .rng import rng_for


def size_for(date: str) -> int:
    return 7 if dt.date.fromisoformat(date).weekday() >= 5 else 6


def adjacency(n):
    return [[d for d, ok in ((c - n, c >= n), (c + n, c < n * n - n), (c - 1, c % n), (c + 1, c % n < n - 1)) if ok]
            for c in range(n * n)]


def random_hamiltonian(n, r):
    """Backbite algorithm starting from a snake path."""
    adj = adjacency(n)
    path = [y * n + (x if y % 2 == 0 else n - 1 - x) for y in range(n) for x in range(n)]
    for _ in range(40 * n * n):
        if r.random() < 0.5:
            path.reverse()
        end = path[-1]
        d = r.choice([d for d in adj[end] if d != path[-2]])
        i = path.index(d)
        path[i + 1:] = path[:i:-1]
    return path


class Budget(Exception):
    pass


def solve(n, numbers, walls, limit=2, budget=200_000):
    """numbers: {cell: k}; walls: set of frozensets. Returns up to `limit` paths.
    Raises Budget if the search is inconclusive."""
    N = n * n
    nb = [0] * N
    for c, ds in enumerate(adjacency(n)):
        for d in ds:
            if frozenset((c, d)) not in walls:
                nb[c] |= 1 << d
    at = {k: c for c, k in numbers.items()}
    K = len(at)
    end = at[K]
    colour = sum(1 << c for c in range(N) if (c // n + c % n) % 2)
    out, path, nodes = [], [at[1]], 0

    def viable(head, free):
        if not free:
            return True
        # parity: an alternating path from a neighbour of head
        b = (free & colour).bit_count()
        w = free.bit_count() - b
        head_black = colour >> head & 1
        same, other = (b, w) if head_black else (w, b)
        if not (other == same or other == same + 1):
            return False
        seen = frontier = nb[head] & free
        while frontier:
            grow = 0
            while frontier:
                low = frontier & -frontier
                grow |= nb[low.bit_length() - 1]
                frontier ^= low
            frontier = grow & free & ~seen
            seen |= frontier
        if seen != free:
            return False
        # every free cell other than the end needs two ways in/out
        avail = free | 1 << head
        m = free & ~(1 << end)
        while m:
            low = m & -m
            if (nb[low.bit_length() - 1] & avail).bit_count() < 2:
                return False
            m ^= low
        return True

    def go(head, free, nxt):
        nonlocal nodes
        nodes += 1
        if nodes > budget:
            raise Budget
        if not free:
            out.append(path.copy())
            return len(out) >= limit
        m = nb[head] & free
        # a neighbour whose only other exit is head must be entered now
        forced = [d for d in _bits(m) if d != end and (nb[d] & free).bit_count() < 2]
        if len(forced) > 1:
            return False
        for d in forced or _bits(m):
            k = numbers.get(d)
            if k is not None and (k != nxt or (k == K and free != 1 << d)):
                continue
            rest = free & ~(1 << d)
            if not viable(d, rest):
                continue
            path.append(d)
            stop = go(d, rest, nxt + (k is not None))
            path.pop()
            if stop:
                return True
        return False

    go(at[1], ((1 << N) - 1) & ~(1 << at[1]), 2)
    return out


def _bits(m):
    while m:
        low = m & -m
        yield low.bit_length() - 1
        m ^= low


def _numbered(path, idx):
    return {path[i]: k + 1 for k, i in enumerate(sorted(idx))}


def generate(date: str) -> dict:
    r = rng_for("trail", date)
    n = size_for(date)
    N = n * n
    adj = adjacency(n)
    path = random_hamiltonian(n, r)
    used = {frozenset(p) for p in zip(path, path[1:])}
    every = [frozenset((c, d)) for c in range(N) for d in adj[c] if c < d]
    k0 = 8 if n == 6 else 10
    idx = {round(i * (N - 1) / (k0 - 1)) for i in range(k0)}
    walls: set = set()
    max_walls = 7 if n == 6 else 11
    while True:
        try:
            sols = solve(n, _numbered(path, idx), walls)
        except Budget:
            sols = None
        if sols is not None and len(sols) == 1:
            break
        alt = next((s for s in sols or [] if s != path), None)
        if alt is not None and len(walls) < max_walls and r.random() < 0.75:
            bad = [e for e in (frozenset(p) for p in zip(alt, alt[1:])) if e not in used]
            walls.add(r.choice(bad))
        elif alt is None and len(walls) < max_walls and r.random() < 0.5:
            walls.add(r.choice([e for e in every if e not in used and e not in walls]))
        else:
            # waypoint in the middle of the longest unnumbered stretch
            s = sorted(idx)
            a, b = max(zip(s, s[1:]), key=lambda p: p[1] - p[0])
            idx.add((a + b) // 2 + r.randint(-1, 1) if b - a > 3 else (a + b) // 2)

    def unique(ix, ws):
        try:
            return len(solve(n, _numbered(path, ix), ws)) == 1
        except Budget:
            return False

    # drop redundant clues
    for w in r.sample(sorted(walls, key=sorted), len(walls)):
        if unique(idx, walls - {w}):
            walls.discard(w)
    for i in r.sample(sorted(idx - {0, N - 1}), len(idx) - 2):
        if len(idx) > 6 and unique(idx - {i}, walls):
            idx.discard(i)
    return {"n": n,
            "numbers": [{"cell": c, "k": k} for c, k in _numbered(path, idx).items()],
            "walls": [{"a": a, "b": b} for a, b in sorted(sorted(w) for w in walls)],
            "solution": path}
