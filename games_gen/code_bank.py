"""Puzzle bank for the coding game (see code.py).

Everything a solver sees sits next to the private fields that prove the answer:
`fix` and `check` for bug rounds, `check` for blank rounds, `count` and `forms`
for cost rounds. None of those are published.

Options are written with the right one first; code.py moves it into place.
Entries with several `variants` alternate between them on successive cycles.
"""
import itertools
import math
import random
import sys
from fractions import Fraction
from itertools import permutations

OUTPUT, BUG, BLANK, COST = [], [], [], []
ASK = "What does this print?"


def output(id, title, *variants, explain, prompt=ASK):
    """Each variant is (code, [right, wrong, wrong, wrong])."""
    OUTPUT.append({"id": f"output-{id}", "kind": "output", "title": title, "variants": [
        {"prompt": prompt, "code": c.strip("\n"), "options": o, "explain": explain[i] if isinstance(explain, list) else explain}
        for i, (c, o) in enumerate(variants)]})


def bug(id, title, prompt, code, line, fix, check, explain):
    BUG.append({"id": f"bug-{id}", "kind": "bug", "title": title, "variants": [
        {"prompt": prompt + " Which line is wrong?", "code": code.strip("\n"), "answer": line, "fix": fix,
         "check": check, "explain": explain}]})


def blank(id, title, prompt, code, options, check, explain):
    BLANK.append({"id": f"blank-{id}", "kind": "blank", "title": title, "variants": [
        {"prompt": prompt, "code": code.strip("\n"), "options": options, "check": check, "explain": explain}]})


def cost(id, title, prompt, code, options, explain, count, forms, sizes=(), exact=False):
    """`count(ns, *size)` measures the snippet; `forms[i](*size)` is option i."""
    COST.append({"id": f"cost-{id}", "kind": "cost", "title": title, "variants": [
        {"prompt": prompt, "code": code.strip("\n"), "options": options, "explain": explain,
         "count": count, "forms": forms, "sizes": sizes, "exact": exact}]})


# ------------------------------------------------------------ check helpers
class TooLong(Exception):
    pass


def traced(fn, limit=2_000_000):
    """Run fn() and return (result, hits by line number) for snippet code only."""
    hits, steps = {}, 0

    def local(frame, event, arg):
        nonlocal steps
        if event == "line":
            steps += 1
            if steps > limit:
                raise TooLong
            hits[frame.f_lineno] = hits.get(frame.f_lineno, 0) + 1
        return local

    def start(frame, event, arg):
        return local if frame.f_code.co_filename == "<puzzle>" else None

    old = sys.gettrace()
    sys.settrace(start)
    try:
        return fn(), hits
    finally:
        sys.settrace(old)


def hits(fn, line):
    return traced(fn)[1].get(line, 0)


class _Fork(Exception):
    def __init__(self, n):
        self.n = n


class Choices:
    """A stand-in for `random.Random` that follows a scripted path of choices."""

    def __init__(self, path):
        self.path, self.used = path, 0

    def _pick(self, n):
        if self.used == len(self.path):
            raise _Fork(n)
        self.used += 1
        return self.path[self.used - 1]

    def randrange(self, a, b=None):
        lo, hi = (0, a) if b is None else (a, b)
        return lo + self._pick(hi - lo)

    def randint(self, a, b):
        return self.randrange(a, b + 1)


def law(fn):
    """Exact distribution of fn(rng) over every path of integer draws."""
    out, todo = {}, [((), Fraction(1))]
    while todo:
        path, p = todo.pop()
        try:
            res = fn(Choices(path))
        except _Fork as f:
            todo += [(path + (i,), p / f.n) for i in range(f.n)]
            continue
        out[res] = out.get(res, 0) + p
    return out


class Feed:
    """rng whose random() returns the given values in turn."""

    def __init__(self, *values):
        self.values = list(values)

    def random(self):
        return self.values.pop(0)


def close(a, b, tol=1e-9):
    return abs(a - b) <= tol * max(1, abs(b))


def harmonic(n):
    return sum(Fraction(1, i) for i in range(1, n + 1))


def solve(a, b):
    """Exact Gauss-Jordan."""
    m = [[Fraction(x) for x in row] + [Fraction(y)] for row, y in zip(a, b)]
    for c in range(len(m)):
        p = next(r for r in range(c, len(m)) if m[r][c])
        m[c], m[p] = m[p], m[c]
        m[c] = [x / m[c][c] for x in m[c]]
        for r in range(len(m)):
            if r != c:
                m[r] = [x - m[r][c] * y for x, y in zip(m[r], m[c])]
    return [row[-1] for row in m]


# ------------------------------------------------------------------- output
output("late-binding", "Bound now or later", ('''
fs = []
for i in range(3):
    j = 10 * i
    fs.append(lambda x, i=i: x + i + j)
print(fs[0](1), fs[2](1))
''', ["21 23", "1 23", "1 3", "23 23"]), ('''
fs = []
for i in range(4):
    j = i * i
    fs.append(lambda x, j=j: x * i + j)
print(fs[1](2), fs[3](2))
''', ["7 15", "3 15", "11 15", "15 15"]),
       explain="A default argument is evaluated when the lambda is made. A free variable is looked up when "
               "it is called, after the loop has finished, so it takes its final value.")

output("generator-in", "Looking consumes", ('''
g = (x * x for x in range(6))
print(9 in g, 4 in g, sum(g))
''', ["True False 0", "True True 55", "True False 41", "True True 0"]), ('''
g = (x * x for x in range(7))
print(4 in g, 25 in g, sum(g))
''', ["True True 36", "True True 91", "True False 0", "True True 86"]),
       explain="`in` on a generator pulls items until it finds a match, and they are gone for good. "
               "A failed search empties it; `sum` adds only what is left.")

output("zip-same", "One iterator, twice", ('''
it = iter(range(1, 10))
pairs = [a * 10 + b for a, b in zip(it, it)]
print(pairs, next(it, -1))
''', ["[12, 34, 56, 78] -1", "[12, 34, 56, 78] 9",
      "[11, 22, 33, 44, 55, 66, 77, 88, 99] -1", "[12, 23, 34, 45, 56, 67, 78, 89] -1"]), ('''
it = iter(range(1, 9))
trips = [a + b + c for a, b, c
         in zip(it, it, it)]
print(trips, next(it, -1))
''', ["[6, 15] -1", "[6, 15] 7", "[6, 15] 8", "[6, 15, 15] -1"]),
       explain="`zip` draws from the same iterator for every slot, so it chunks the stream. "
               "The leftover items are consumed by the final, incomplete chunk before `zip` notices it has run out.")

output("mutable-default", "A list that remembers", ('''
def add(x, acc=[]):
    acc.append(x)
    return acc

a = add(1)
b = add(2, [])
c = add(3)
print(a, b, c)
''', ["[1, 3] [2] [1, 3]", "[1] [2] [3]", "[1] [2] [1, 3]", "[1, 2, 3] [2] [1, 2, 3]"]),
       explain="The default list is created once, at definition time. `a` and `c` are the same object; "
               "`b` got its own list. All three are printed after both appends.")

output("slice-assign", "Every other one", ('''
a = list(range(8))
a[1::2] = a[::2]
print(a)
''', ["[0, 0, 2, 2, 4, 4, 6, 6]", "[0, 0, 0, 0, 0, 0, 0, 0]",
      "[1, 1, 3, 3, 5, 5, 7, 7]", "[0, 1, 2, 3, 0, 2, 4, 6]"]), ('''
a = list(range(8))
a[::2] = a[:4]
print(a)
''', ["[0, 1, 1, 3, 2, 5, 3, 7]", "[0, 1, 2, 3, 4, 5, 6, 7]",
      "[0, 1, 2, 3, 0, 5, 2, 7]", "[0, 0, 1, 1, 2, 2, 3, 3]"]),
       explain="The right-hand slice is a copy taken before anything is written, so the assignment "
               "reads only original values and places them at every other index.")

output("heap-ops", "Heap juggling", ('''
from heapq import *
h = [5, 1, 4]
heapify(h)
heappush(h, 2)
a = heappushpop(h, 0)
b = heapreplace(h, 0)
c = heappop(h)
print(a, b, c)
''', ["0 1 0", "1 0 2", "0 1 2", "1 2 0"]), ('''
from heapq import *
h = [7, 3, 9]
heapify(h)
a = heapreplace(h, 1)
b = heappushpop(h, 8)
c = heappop(h)
print(a, b, c)
''', ["3 1 7", "1 3 7", "3 8 1", "1 7 8"]),
       explain="`heappushpop` pushes first and then pops, so a new minimum comes straight back. "
               "`heapreplace` pops first and then pushes, so it can never return the new item.")

output("dict-order", "Order of arrival", ('''
d = dict.fromkeys("banana", 0)
d["b"] = 1
del d["a"]
d["a"] = 2
print("".join(d), len(d))
''', ["bna 3", "ban 3", "nba 3", "bnaa 4"]), ('''
d = {c: i for i, c in enumerate("gamma")}
d.pop("g")
d["g"] = d["a"]
print("".join(d), *d.values())
''', ["amg 4 3 4", "gam 4 4 3", "amg 1 3 1", "amg 4 3 1"]),
       explain="A dict keeps the order in which keys were first inserted. Overwriting keeps the position; "
               "deleting and re-inserting moves the key to the end. Repeated keys keep the latest value.")

output("bit-tricks", "Lowest bits", ('''
x = 44
print(x & -x, x & (x - 1), x ^ (x >> 1))
''', ["4 40 58", "4 43 58", "2 40 22", "8 40 62"]), ('''
x = 52
print(x & -x, x | (x - 1), x & (x - 1))
''', ["4 55 48", "4 53 48", "2 55 50", "4 55 51"]),
       explain=["$44 = 101100_2$. `x & -x` isolates the lowest set bit, `x & (x - 1)` clears it, and "
                "`x ^ (x >> 1)` is the Gray code $111010_2 = 58$.",
                "$52 = 110100_2$. `x & -x` isolates the lowest set bit, `x | (x - 1)` fills the zeros "
                "below it, and `x & (x - 1)` clears it."])

output("extended-euclid", "Back-substitution", ('''
def g(a, b):
    if b == 0:
        return a, 1, 0
    d, x, y = g(b, a % b)
    return d, y, x - (a // b) * y

print(g(30, 12))
''', ["(6, 1, -2)", "(6, -2, 1)", "(6, -1, 3)", "(3, 1, -2)"]), ('''
def g(a, b):
    if b == 0:
        return a, 1, 0
    d, x, y = g(b, a % b)
    return d, y, x - (a // b) * y

print(g(35, 15))
''', ["(5, 1, -2)", "(5, -2, 1)", "(5, -1, 3)", "(5, 1, -3)"]),
       explain="This is the extended Euclidean algorithm: it returns $(d, x, y)$ with $ax + by = d = "
               "\\gcd(a, b)$. Here $x = 1$ and $y = -2$.")

output("sieve-overwrite", "Last writer wins", ('''
f = list(range(20))
for p in range(2, 20):
    for m in range(p * p, 20, p):
        f[m] = p
print(f[12], f[16], f[17], f[18])
''', ["3 4 17 3", "2 2 17 2", "6 8 17 9", "3 4 1 3"]),
       explain="Every $p$ is used, prime or not, and later ones overwrite. So `f[m]` ends as the largest "
               "divisor $p$ of $m$ with $p^2 \\le m$: 3, 4 and 3. Primes are never written.")

output("coin-loops", "Which loop is outside?", ('''
a = [1, 0, 0, 0, 0, 0]
b = a[:]
for c in (1, 2):
    for n in range(c, 6):
        a[n] += a[n - c]
for n in range(1, 6):
    for c in (1, 2):
        if c <= n:
            b[n] += b[n - c]
print(a[5], b[5])
''', ["3 8", "8 3", "3 5", "8 8"]),
       explain="Coins on the outside counts unordered ways to make 5 (3 of them). Amount on the outside "
               "counts ordered sequences, which is Fibonacci: 8.")

output("groupby", "Runs, not groups", ('''
from itertools import groupby
s = "aabccca"
print(*[k + str(len(list(g)))
        for k, g in groupby(s)])
''', ["a2 b1 c3 a1", "a3 b1 c3", "a2 b1 c3", "a1 a2 b1 c3"]), ('''
from itertools import groupby
s = [1, 3, 2, 4, 5, 6, 7]
key = lambda x: x % 2
print(*[sum(g) for _, g in groupby(s, key)])
''', ["4 6 5 6 7", "16 12", "4 6 18", "1 3 6 5 6 7"]),
       explain="`itertools.groupby` groups only adjacent items with equal keys, like run-length encoding. "
               "A key that reappears later starts a new group.")

output("ruler", "Recursive yields", ('''
def h(n):
    if n:
        yield from h(n - 1)
        yield n
        yield from h(n - 1)

print(*h(3), sep="")
''', ["1213121", "3212111", "1121123", "3211211"]), ('''
def h(n):
    if n:
        yield n
        yield from h(n - 1)
        yield from h(n - 1)

print(*h(3), sep="")
''', ["3211211", "1213121", "1121123", "3221111"]),
       explain=["An in-order walk of a complete binary tree: the ruler sequence, which also gives the disc "
                "moved at each step of the Towers of Hanoi.",
                "A pre-order walk of a complete binary tree: each node is printed before both of its subtrees."])

output("send", "Talking to a generator", ('''
def acc():
    total = 0
    while True:
        x = yield total
        total += x or 1

g = acc()
print(next(g), g.send(5), next(g),
      g.send(0))
''', ["0 5 6 7", "0 5 5 5", "0 5 6 6", "1 6 7 8"]),
       explain="`send` supplies the value of the paused `yield` and runs to the next one. `next` sends "
               "`None`. Both `None` and `0` are falsy, so each adds 1.")

output("genexp-scope", "When is it evaluated?", ('''
xs = [1, 2, 3]
k = 2
g = (x * k for x in xs)
xs = [4, 5]
k = 10
print(list(g))
''', ["[10, 20, 30]", "[40, 50]", "[2, 4, 6]", "[8, 10]"]), ('''
xs = [1, 2, 3]
k = 2
g = (x * k for x in xs)
xs.append(4)
k = 10
print(list(g))
''', ["[10, 20, 30, 40]", "[2, 4, 6]", "[10, 20, 30]", "[2, 4, 6, 8]"]),
       explain="Only the outermost iterable is bound when a generator expression is created. Its contents, "
               "and `k`, are read when it is consumed. Rebinding `xs` has no effect; mutating the list does.")

output("bisect", "Either side of a tie", ('''
from bisect import *
a = [1, 3, 3, 3, 7]
i = bisect_left(a, 3)
j = bisect_right(a, 3)
insort(a, 5)
print(i, j, bisect(a, 6))
''', ["1 4 5", "1 3 5", "2 4 5", "1 4 4"]),
       explain="`bisect_left` gives the first index of the 3s, `bisect_right` (also `bisect`) one past the "
               "last. After inserting 5 the list is $[1,3,3,3,5,7]$, so 6 goes at index 5.")

output("counter", "Counter arithmetic", ('''
from collections import Counter
a = Counter("aaab")
b = Counter("abbc")
c = a - b
a.subtract(b)
print(len(c), len(a), a["b"], c["b"])
''', ["1 3 -1 0", "3 3 -1 -1", "1 1 0 0", "1 2 -1 0"]),
       explain="The `-` operator keeps only positive counts, leaving just `a: 2`. `subtract` works in "
               "place and keeps zero and negative counts, so `a` has keys a, b and c.")


# ---------------------------------------------------------------------- bug
def _lower(ns):
    f = ns["lower_bound"]
    lists = [list(c) for n in range(5) for c in itertools.combinations_with_replacement(range(4), n)]
    return all(f(a, x) == sum(y < x for y in a) for a in lists for x in range(-1, 5))


bug("lower-bound", "Binary search", "`lower_bound` returns the first index `i` with `a[i] >= x` (or `len(a)`) "
    "in a sorted list.", '''
def lower_bound(a, x):
    lo, hi = 0, len(a)
    while lo < hi:
        mid = (lo + hi) // 2
        if a[mid] < x:
            lo = mid
        else:
            hi = mid
    return lo
''', 6, "            lo = mid + 1", _lower,
    "When `hi == lo + 1`, `mid == lo`, so `lo = mid` makes no progress and loops for ever. `a[mid] < x` "
    "rules `mid` out: use `lo = mid + 1`.")

bug("reservoir", "Reservoir sampling", "`sample` should return a uniform random `k`-subset of a stream.", '''
def sample(stream, k, rng):
    res = []
    for i, x in enumerate(stream):
        if i < k:
            res.append(x)
        else:
            j = rng.randrange(i)
            if j < k:
                res[j] = x
    return res
''', 7, "            j = rng.randrange(i + 1)",
    lambda ns: _uniform(law(lambda r: frozenset(ns["sample"](range(5), 2, r))), 10),
    "With 0-based `i`, the new item is the $(i+1)$th, and should be kept with probability $k/(i+1)$. "
    "`randrange(i)` keeps it with probability $k/i$.")


def _uniform(dist, n):
    return len(dist) == n and len(set(dist.values())) == 1


def _welford(ns):
    xs = [2, 4, 4, 9, 11]
    return close(ns["variance"](xs), 14.5)


bug("welford", "Running variance", "`variance` computes the unbiased sample variance in one pass (Welford).", '''
def variance(xs):
    n = mean = m2 = 0
    for x in xs:
        n += 1
        d = x - mean
        mean += d / n
        m2 += d * d
    return m2 / (n - 1)
''', 7, "        m2 += d * (x - mean)", _welford,
    "The update needs one deviation from the old mean and one from the new: "
    "$M_2 \\mathrel{+}= (x - \\bar x_{n-1})(x - \\bar x_n)$. Squaring the old deviation overshoots.")

bug("fisher-yates", "A fair shuffle", "`shuffle` should make every ordering of the list equally likely.", '''
def shuffle(a, rng):
    n = len(a)
    for i in range(n - 1, 0, -1):
        j = rng.randrange(n)
        a[i], a[j] = a[j], a[i]
    return a
''', 4, "        j = rng.randrange(i + 1)",
    lambda ns: _uniform(law(lambda r: tuple(ns["shuffle"]([0, 1, 2], r))), 6),
    "Drawing from all $n$ positions gives $n^{n-1}$ equally likely paths, which cannot divide evenly "
    "among $n!$ orderings. Fisher-Yates draws from $\\{0,\\dots,i\\}$.")


def _metropolis(ns):
    ns["math"] = math
    f = ns["step"]
    logp = {0.0: 0.0, 1.0: -1.0}.__getitem__

    class R(Feed):
        def gauss(self, mu, sd):
            return 1.0

    # accept a downhill move exactly when u < exp(-1)
    return all(f(0.0, logp, R(u)) == (1.0 if u < math.exp(-1) else 0.0) for u in (0.01, 0.2, 0.36, 0.38, 0.9))


bug("metropolis", "Metropolis step", "`step` is one random-walk Metropolis update for a log density `logp`.", '''
import math

def step(x, logp, rng):
    y = rng.gauss(x, 1.0)
    log_ratio = logp(y) - logp(x)
    if rng.random() < log_ratio:
        return y
    return x
''', 6, "    if math.log(rng.random()) < log_ratio:", _metropolis,
    "Accept with probability $\\min(1, e^{r})$ where $r$ is the log ratio: test $\\log u < r$. Comparing "
    "$u$ with $r$ itself rejects every downhill move.")


def _lse(ns):
    ns["math"] = math
    return all(close(ns["logsumexp"](xs), math.log(sum(map(math.exp, xs)))) for xs in ([0, 0], [1, 2, 3], [-5, 4]))


bug("logsumexp", "Log-sum-exp", "`logsumexp` returns $\\log \\sum_i e^{x_i}$ without overflow.", '''
import math

def logsumexp(xs):
    m = max(xs)
    total = 0.0
    for x in xs:
        total += math.exp(x - m)
    return math.log(total)
''', 8, "    return m + math.log(total)", _lse,
    "Factoring out $e^m$ gives $\\log\\sum e^{x_i} = m + \\log \\sum e^{x_i - m}$. The return forgets "
    "to add $m$ back.")


def _expo(ns):
    ns["math"] = math
    return all(close(1 - math.exp(-4 * ns["exponential"](4, Feed(u))), u) for u in (0.1, 0.5, 0.9))


bug("inverse-cdf", "Inverse transform", "`exponential` draws from an Exponential distribution with the "
    "given rate.", '''
import math

def exponential(rate, rng):
    u = rng.random()
    tail = 1.0 - u
    x = -math.log(tail) * rate
    return x
''', 6, "    x = -math.log(tail) / rate", _expo,
    "Solving $1 - e^{-\\lambda x} = u$ gives $x = -\\log(1-u)/\\lambda$. The mean must be $1/\\lambda$, "
    "so a bigger rate should give smaller draws.")


def _window(ns):
    f = ns["longest"]
    lists = [list(c) for n in range(5) for c in itertools.product((1, 2, 4), repeat=n)]
    return all(f(a, t) == max((j - i for i in range(len(a)) for j in range(i, len(a) + 1) if sum(a[i:j]) <= t),
                              default=0) for a in lists for t in range(9))


bug("window", "Sliding window", "`longest` returns the length of the longest contiguous block of positive "
    "integers `a` with sum at most `t`.", '''
def longest(a, t):
    lo = total = best = 0
    for hi in range(len(a)):
        total += a[hi]
        while total > t:
            total -= a[lo]
            lo += 1
        best = max(best, hi - lo)
    return best
''', 8, "        best = max(best, hi - lo + 1)", _window,
    "The window includes both ends, `a[lo..hi]`, so its length is `hi - lo + 1`.")


def _uf(ns):
    find, union = ns["find"], ns["union"]
    p = list(range(5))
    for a, b in ((0, 1), (0, 2), (3, 0)):
        union(p, a, b)
    return len({find(p, i) for i in range(4)}) == 1 and find(p, 4) != find(p, 0)


bug("union-find", "Union-find", "`union` should merge the sets containing `a` and `b`.", '''
def find(p, x):
    while p[x] != x:
        p[x] = p[p[x]]
        x = p[x]
    return x

def union(p, a, b):
    ra = find(p, a)
    rb = find(p, b)
    if ra != rb:
        p[a] = rb
''', 11, "        p[ra] = rb", _uf,
    "Only the root may be re-pointed. `p[a] = rb` moves `a` (and whatever hangs below it) but abandons "
    "the rest of its old set.")


def _kadane(ns):
    f = ns["max_run"]
    lists = [list(c) for n in range(1, 5) for c in itertools.product([-3, -1, 2], repeat=n)]
    return all(f(a) == max(sum(a[i:j]) for i in range(len(a)) for j in range(i + 1, len(a) + 1)) for a in lists)


bug("kadane", "Maximum run", "`max_run` returns the largest sum of a non-empty contiguous block of `a`.", '''
def max_run(a):
    cur = 0
    best = 0
    for x in a:
        cur = max(x, cur + x)
        best = max(best, cur)
    return best
''', 3, "    best = a[0]", _kadane,
    "`best = 0` silently allows the empty block, so an all-negative list gives 0. Start from `a[0]` (or "
    "$-\\infty$).")


def _ways(ns):
    return all(ns["ways"]([1, 2, 5], n) == sum(a + 2 * b + 5 * c == n for a in range(n + 1)
                                               for b in range(n + 1) for c in range(n + 1))
               for n in range(12))


bug("coin-base", "Counting change", "`ways` counts the multisets of coins that total `n`.", '''
def ways(coins, n):
    dp = [0] * (n + 1)
    dp[0] = 0
    for c in coins:
        for s in range(c, n + 1):
            dp[s] += dp[s - c]
    return dp[n]
''', 3, "    dp[0] = 1", _ways,
    "There is exactly one way to make 0: take no coins. With `dp[0] = 0` every entry stays zero.")


def _edit(ns):
    f = ns["distance"]
    cases = {("", ""): 0, ("a", ""): 1, ("", "ab"): 2, ("a", "a"): 0, ("kitten", "sitting"): 3,
             ("flaw", "lawn"): 2, ("abc", "abc"): 0}
    return all(f(*k) == v for k, v in cases.items())


bug("edit-distance", "Edit distance", "`distance` is the Levenshtein distance between strings `s` and `t`.", '''
def distance(s, t):
    row = list(range(len(t) + 1))
    for i, a in enumerate(s, 1):
        new = [i]
        for j, b in enumerate(t, 1):
            new.append(min(
                row[j] + 1,
                new[j - 1] + 1,
                row[j - 1] + (a == b)))
        row = new
    return row[-1]
''', 9, "                row[j - 1] + (a != b)))", _edit,
    "The diagonal move is free when the characters match and costs 1 when they differ: `(a != b)`.")


def _merge(ns):
    f = ns["merge"]
    return all(f(a, b) == sorted(a + b) for a in ([], [1], [1, 4], [5, 6]) for b in ([], [2], [2, 3], [0, 9]))


bug("merge", "Merging", "`merge` combines two sorted lists into one sorted list.", '''
def merge(a, b):
    out = []
    i = j = 0
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            out.append(a[i])
            i += 1
        else:
            out.append(b[j])
            j += 1
    return out + a[i:]
''', 11, "    return out + a[i:] + b[j:]", _merge,
    "When the loop ends either list may still have a tail. Returning only `a[i:]` drops whatever is left "
    "of `b`.")


def _select(ns):
    f = ns["select"]
    lists = [list(c) for n in range(1, 5) for c in itertools.product(range(4), repeat=n)]
    return all(f(a, k, random.Random(k)) == sorted(a)[k] for a in lists for k in range(len(a)))


bug("quickselect", "Quickselect", "`select` returns the `k`th smallest element of `a`, counting from 0.", '''
def select(a, k, rng):
    p = rng.choice(a)
    lo = [x for x in a if x < p]
    eq = [x for x in a if x == p]
    hi = [x for x in a if x > p]
    if k < len(lo):
        return select(lo, k, rng)
    if k <= len(lo) + len(eq):
        return p
    return select(hi, k - len(lo + eq), rng)
''', 8, "    if k < len(lo) + len(eq):", _select,
    "Ranks `len(lo)` to `len(lo) + len(eq) - 1` belong to the pivot. With `<=`, the first element of `hi` "
    "is wrongly reported as `p`.")


def _boot(ns):
    means = {ns["boot_means"]([0, 3, 6], 1, random.Random(s))[0] for s in range(200)}
    return len(means) > 1 and {0.0, 6.0} <= means


bug("bootstrap", "Bootstrap", "`boot_means` returns `reps` bootstrap replicates of the sample mean.", '''
def boot_means(data, reps, rng):
    n = len(data)
    out = []
    for _ in range(reps):
        resample = rng.sample(data, n)
        out.append(sum(resample) / n)
    return out
''', 5, "        resample = rng.choices(data, k=n)", _boot,
    "The bootstrap resamples with replacement. `sample` draws without replacement, so each replicate is a "
    "permutation of the data with the same mean.")


def _is(ns):
    p, q = {0: 0.9, 1: 0.1}, {0: 0.5, 1: 0.5}

    class R:
        def __init__(self):
            self.i = 0

        def draw(self):
            self.i += 1
            return self.i % 2

    return close(ns["estimate"](lambda x: x, p.get, q.get, R().draw, 10), 0.1)


bug("importance", "Importance sampling", "`estimate` approximates $E_p[f(X)]$ using draws from a proposal "
    "with density `q`.", '''
def estimate(f, p, q, draw_q, n):
    total = 0.0
    for _ in range(n):
        x = draw_q()
        total += f(x) * q(x) / p(x)
    return total / n
''', 5, "        total += f(x) * p(x) / q(x)", _is,
    "$E_p f = E_q\\left[f(X)\\,p(X)/q(X)\\right]$: the weight is target over proposal.")


def _bfs(ns):
    g = {0: [1, 2], 1: [3], 2: [4], 3: [5], 4: [3], 5: [], 6: []}
    return ns["distances"](g, 0) == {0: 0, 1: 1, 2: 1, 3: 2, 4: 2, 5: 3}


bug("bfs", "Shortest paths", "`distances` gives the fewest edges from `s` to each reachable node of graph "
    "`g`.", '''
from collections import deque

def distances(g, s):
    dist = {s: 0}
    queue = deque([s])
    while queue:
        u = queue.popleft()
        for v in g[u]:
            if v not in dist:
                dist[v] = dist[s] + 1
                queue.append(v)
    return dist
''', 10, "                dist[v] = dist[u] + 1", _bfs,
    "A newly found node is one edge further than the node `u` it was found from, not than the source.")


# -------------------------------------------------------------------- blank
FILL = "Fill the blank so that "


blank("welford", "Welford update", FILL + "`variance` returns the unbiased sample variance.", '''
def variance(xs):
    n = mean = m2 = 0
    for x in xs:
        n += 1
        d = x - mean
        mean += d / n
        m2 += ____
    return m2 / (n - 1)
''', ["d * (x - mean)", "d * d", "(x - mean) ** 2", "d * (x - mean) / n"], _welford,
      "Use the deviation from the old mean times the deviation from the new one.")

blank("reservoir-one", "Keep one", FILL + "`pick` returns each item of the stream with equal probability.", '''
def pick(stream, rng):
    keep = None
    for i, x in enumerate(stream, 1):
        if rng.randrange(____) == 0:
            keep = x
    return keep
''', ["i", "i + 1", "2", "i * i"], lambda ns: _uniform(law(lambda r: ns["pick"]("abcd", r)), 4),
      "Item $i$ replaces the current one with probability $1/i$. It then survives with probability "
      "$\\prod_{j>i}(1-1/j) = i/n$, giving $1/n$ overall.")


def _bexp(ns):
    ns["math"] = math
    return all(close(1 - math.exp(-3 * ns["draw"](3, Feed(u))), u) for u in (0.1, 0.5, 0.9))


blank("exp-quantile", "Sampling a waiting time", FILL + "`draw` samples from Exponential with rate `lam`.", '''
import math

def draw(lam, rng):
    u = rng.random()
    return ____
''', ["-math.log(1 - u) / lam", "-math.log(1 - u) * lam", "math.exp(-lam * u)",
      "-lam * math.log(u)"], _bexp, "Invert $F(x) = 1 - e^{-\\lambda x}$.")


def _anti(ns):
    return all(close(ns["estimate"](lambda u: 3 * u + 1, 5, random.Random(s)), 2.5) for s in range(3))


blank("antithetic", "Antithetic variates", FILL + "`estimate` uses antithetic pairs to estimate "
      "$\\int_0^1 f$. For linear `f` it should be exact.", '''
def estimate(f, n, rng):
    total = 0.0
    for _ in range(n):
        u = rng.random()
        v = ____
        total += (f(u) + f(v)) / 2
    return total / n
''', ["1 - u", "u", "-u", "u / 2"], _anti,
      "$1-u$ is also uniform and perfectly negatively correlated with $u$, so for monotone $f$ the pair "
      "average has lower variance, and zero variance when $f$ is linear.")


def _hastings(ns):
    p = [0.2, 0.3, 0.5]
    q = [[0, 0.7, 0.3], [0.4, 0, 0.6], [0.9, 0.1, 0]]
    f = ns["accept"]
    return all(close(p[x] * q[x][y] * f(x, y, p.__getitem__, lambda a, b: q[a][b]),
                     p[y] * q[y][x] * f(y, x, p.__getitem__, lambda a, b: q[a][b]))
               for x in range(3) for y in range(3) if x != y)


blank("hastings", "Hastings correction", FILL + "the chain has stationary density `p`. `q(a, b)` is the "
      "density of proposing `b` from `a`.", '''
def accept(x, y, p, q):
    """Probability of moving x -> y."""
    ratio = ____
    return min(1.0, ratio)
''', ["p(y)*q(y, x) / (p(x)*q(x, y))", "p(y)*q(x, y) / (p(x)*q(y, x))", "p(y) / p(x)",
      "p(x)*q(x, y) / (p(y)*q(y, x))"], _hastings,
      "Detailed balance needs $p(x)q(x,y)\\alpha(x,y) = p(y)q(y,x)\\alpha(y,x)$: the reverse move goes on "
      "top.")


def _markov(ns):
    P = [[Fraction(x, 10) for x in r] for r in ([5, 5, 0], [2, 2, 6], [3, 0, 7])]
    a = [[P[i][j] - (i == j) for i in range(3)] for j in range(2)] + [[1, 1, 1]]
    pi = ns["stationary"]([[float(x) for x in r] for r in P])
    return all(close(x, y, 1e-6) for x, y in zip(pi, solve(a, [0, 0, 1])))


blank("stationary", "Power iteration", FILL + "`stationary` finds the stationary distribution of a chain "
      "with `P[a][b]` = Pr(a to b).", '''
def stationary(P, steps=200):
    n = len(P)
    pi = [1 / n] * n
    for _ in range(steps):
        pi = [sum(pi[i] * P____
                  for i in range(n))
              for j in range(n)]
    return pi
''', ["[i][j]", "[j][i]", "[i][i]", "[j][j]"], _markov,
      "$\\pi_j = \\sum_i \\pi_i P_{ij}$: sum over the state you come from, $i$.")

blank("power", "Square and multiply", FILL + "`power` computes `x ** n` for integers `n >= 0`.", '''
def power(x, n):
    r = 1
    while n:
        if ____:
            r *= x
        x *= x
        n >>= 1
    return r
''', ["n & 1", "n % 2 == 0", "n > 1", "x & 1"],
      lambda ns: all(ns["power"](x, n) == x ** n for x in (2, 3) for n in range(9)),
      "Multiply in the current square whenever the lowest remaining bit of $n$ is 1: $O(\\log n)$ "
      "multiplications.")

blank("sieve", "Sieve of Eratosthenes", FILL + "`primes` lists the primes up to `n`.", '''
def primes(n):
    seen = set()
    out = []
    for p in range(2, n + 1):
        if p not in seen:
            out.append(p)
            seen.update(range(____, n+1, p))
    return out
''', ["p * p", "p + 1", "p * p + p", "2 * p + p"],
      lambda ns: all(ns["primes"](n) == [p for p in range(2, n + 1) if all(p % d for d in range(2, p))]
                     for n in (2, 4, 30, 100)),
      "Smaller multiples of $p$ have a smaller prime factor and are already crossed out, so start at "
      "$p^2$.")


def _fenwick(ns):
    n = 8
    t = [0] * (n + 1)
    vals = [3, 1, 4, 1, 5, 9, 2, 6]
    for i, v in enumerate(vals, 1):
        ns["add"](t, i, v)
    return all(ns["total"](t, i) == sum(vals[:i]) for i in range(n + 1))


blank("fenwick", "Fenwick tree", FILL + "`total(t, i)` gives the sum of the first `i` values added "
      "(indices start at 1).", '''
def add(t, i, v):
    while i < len(t):
        t[i] += v
        i += ____

def total(t, i):
    s = 0
    while i:
        s += t[i]
        i &= i - 1
    return s
''', ["i & -i", "i & (i - 1)", "1", "i >> 1"], _fenwick,
      "Adding the lowest set bit jumps to the next node whose range covers position `i`.")

blank("gcd", "Euclid", FILL + "`gcd` returns the greatest common divisor of positive integers.", '''
def gcd(a, b):
    if b == 0:
        return a
    return gcd(b, ____)
''', ["a % b", "a - b", "b % a", "a // b"],
      lambda ns: all(ns["gcd"](a, b) == math.gcd(a, b) for a in range(1, 30) for b in range(1, 30)),
      "$\\gcd(a,b) = \\gcd(b, a \\bmod b)$. The second argument strictly decreases, so it terminates.")

blank("bayes", "Bayes' rule", FILL + "`update` returns the posterior probabilities of the hypotheses.", '''
def update(prior, lik):
    post = [p*q for p, q in zip(prior, lik)]
    z = ____
    return [x / z for x in post]
''', ["sum(post)", "len(post)", "max(post)", "sum(prior)"],
      lambda ns: all(close(a, b) for a, b in zip(ns["update"]([0.5, 0.3, 0.2], [0.1, 0.4, 0.8]),
                                                  [5 / 33, 12 / 33, 16 / 33])),
      "The normalising constant is the marginal likelihood $\\sum_h \\pi(h)L(h)$, the sum of the "
      "unnormalised posterior.")


def _softmax(ns):
    ns["math"] = math
    for xs in ([0.0, 1.0], [2000.0, 0.0], [-2000.0, -2001.0]):
        m = max(xs)
        w = [math.exp(x - m) for x in xs]
        if not all(close(a, b / sum(w)) for a, b in zip(ns["softmax"](xs), w)):
            return False
    return True


blank("softmax", "Stable softmax", FILL + "`softmax` never overflows or divides by zero, for any finite "
      "floats.", '''
import math

def softmax(xs):
    c = ____
    w = [math.exp(x - c) for x in xs]
    s = sum(w)
    return [v / s for v in w]
''', ["max(xs)", "min(xs)", "sum(xs) / len(xs)", "0"], _softmax,
      "Any shift gives the same ratios, but shifting by the maximum keeps every exponent at most 0 and "
      "makes one term exactly 1.")


def _knap(ns):
    items = [(2, 3), (3, 4), (4, 5), (5, 6)]
    return all(ns["knapsack"](items, W) == max(sum(v for _, v in s) for k in range(5)
               for s in itertools.combinations(items, k) if sum(w for w, _ in s) <= W) for W in range(12))


blank("knapsack", "0/1 knapsack", FILL + "`knapsack` uses each `(weight, value)` item at most once.", '''
def knapsack(items, W):
    best = [0] * (W + 1)
    for w, v in items:
        for c in ____:
            best[c] = max(best[c],
                          best[c - w] + v)
    return best[W]
''', ["range(W, w - 1, -1)", "range(w, W + 1)", "range(W, w, -1)", "range(w - 1, W)"], _knap,
      "Going downwards, `best[c - w]` still refers to the table without this item. Upwards would allow "
      "reuse, and `c = w` must be included.")

blank("horner", "Horner's rule", FILL + "`poly` evaluates a polynomial with coefficients listed from the "
      "highest degree down.", '''
def poly(coeffs, x):
    y = 0
    for c in coeffs:
        y = ____
    return y
''', ["y * x + c", "y + c * x", "(y + c) * x", "y * c + x"],
      lambda ns: all(ns["poly"]([2, -3, 0, 5], x) == 2 * x**3 - 3 * x**2 + 5 for x in range(-3, 4)),
      "$a x^2 + bx + c = (a x + b)x + c$: each step multiplies what you have by $x$ and adds the next "
      "coefficient.")


def _neumann(ns):
    f, won = ns["fair"], {}
    for a, b in itertools.product((0, 1), repeat=2):
        flips = iter([a, b])
        try:
            r = f(lambda: next(flips))
        except StopIteration:
            continue
        pa, pb = (Fraction(7, 10) if x else Fraction(3, 10) for x in (a, b))
        won[r] = won.get(r, 0) + pa * pb
    return set(won) == {0, 1} and won[0] == won[1]


blank("von-neumann", "A fair coin from a bent one", FILL + "`fair` returns 0 or 1 with equal chance. "
      "`flip()` gives 1 with unknown probability $p$.", '''
def fair(flip):
    while True:
        a = flip()
        b = flip()
        if ____:
            return a
''', ["a != b", "a == b", "a or b", "a and b"], _neumann,
      "Von Neumann's trick: the outcomes 10 and 01 both have probability $p(1-p)$. Discard the rest and "
      "try again.")


def _geom(ns):
    ns["math"] = math
    for p in (0.2, 0.7):
        for u in (0.05, 0.3, 0.6, 0.95, 0.999):
            k = 1
            while 1 - (1 - p) ** k < u:
                k += 1
            if ns["geometric"](p, Feed(u)) != k:
                return False
    return True


blank("geometric", "Sampling a geometric", FILL + "`geometric` samples the number of trials up to the "
      "first success.", '''
import math

def geometric(p, rng):
    u = rng.random()
    top = math.log(1 - u)
    return math.ceil(top / ____)
''', ["math.log(1 - p)", "math.log(p)", "(1 - p)", "-p"], _geom,
      "The smallest $k$ with $1-(1-p)^k \\ge u$ is $\\lceil \\log(1-u)/\\log(1-p) \\rceil$.")

# --------------------------------------------------------------------- cost
_lg = math.log2
NS = tuple((2 ** k,) for k in range(8, 15))
BIG_O = "How does the number of times line {} runs grow with `n`?"


def _line(fn, line):
    return lambda ns, *a: hits(lambda: ns[fn](*a), line)


cost("harmonic", "Stepping by i", BIG_O.format(5), '''
def f(n):
    c = 0
    for i in range(1, n + 1):
        for j in range(0, n, i):
            c += 1
    return c
''', ["Θ(n log n)", "Θ(n)", "Θ(n√n)", "Θ(n²)"],
     "The inner loop runs $\\lceil n/i \\rceil$ times, and $\\sum_{i \\le n} n/i \\approx n \\ln n$.",
     _line("f", 5), [lambda n: n * _lg(n), lambda n: n, lambda n: n ** 1.5, lambda n: n * n], NS)

cost("doubling", "Doubling outside", BIG_O.format(6), '''
def f(n):
    c = 0
    i = 1
    while i < n:
        for _ in range(i):
            c += 1
        i *= 2
    return c
''', ["Θ(n)", "Θ(n log n)", "Θ(log n)", "Θ(n²)"],
     "The inner loop does $1 + 2 + 4 + \\dots$, a geometric series bounded by twice its last term, so "
     "it is linear.",
     _line("f", 6), [lambda n: n, lambda n: n * _lg(n), lambda n: _lg(n), lambda n: n * n], NS)

cost("fib", "Naive Fibonacci", "How does the number of calls to `fib` grow with `n`?", '''
def fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)
''', ["Θ(φⁿ), φ ≈ 1.618", "Θ(2ⁿ)", "Θ(n²)", "Θ(n)"],
     "The call count obeys $C_n = C_{n-1} + C_{n-2} + 1$, so $C_n = 2F_{n+1} - 1$, which grows like "
     "$\\varphi^n$, strictly slower than $2^n$.",
     _line("fib", 2), [lambda n: 1.6180339887 ** n, lambda n: 2 ** n, lambda n: n * n, lambda n: n],
     tuple((n,) for n in range(10, 23, 2)))

cost("dedupe", "Membership in a list", "`xs` has length `n` with `k` distinct values, evenly mixed. How "
     "does the number of equality tests grow?", '''
def unique(xs):
    seen = []
    for x in xs:
        if x not in seen:
            seen.append(x)
    return seen
''', ["Θ(nk)", "Θ(n)", "Θ(n²)", "Θ(n log k)"],
     "`in` on a list is a linear scan of up to $k$ elements, repeated $n$ times: $\\Theta(nk)$. A set "
     "would give expected $\\Theta(n)$.",
     lambda ns, n, k: _count_eq(ns, n, k),
     [lambda n, k: n * k, lambda n, k: n, lambda n, k: n * n, lambda n, k: n * _lg(k)],
     ((400, 4), (800, 16), (1600, 64), (3200, 64), (6400, 128)))


def _count_eq(ns, n, k):
    c = [0]

    class V:
        def __init__(self, v):
            self.v = v

        def __eq__(self, o):
            c[0] += 1
            return self.v == o.v

    ns["unique"]([V(i % k) for i in range(n)])
    return c[0]


def _coupon(ns, n):
    # expected further draws from j seen: E_j = n/(n-j) + E_{j+1}
    a = [[(i == j) - (i + 1 == j) for j in range(n)] for i in range(n)]
    return solve(a, [Fraction(n, n - i) for i in range(n)])[0]


cost("coupon", "Collect them all", "What is the expected value returned by `f(4, rng)`?", '''
def f(n, rng):
    seen = set()
    draws = 0
    while len(seen) < n:
        seen.add(rng.randrange(n))
        draws += 1
    return draws
''', ["25/3", "8", "16", "7"],
     "Coupon collecting: waiting times are geometric, so $E = 4(1 + \\tfrac12 + \\tfrac13 + \\tfrac14) "
     "= \\tfrac{25}{3}$.",
     _coupon, [lambda n: Fraction(25, 3), lambda n: 8, lambda n: 16, lambda n: 7], ((4,),), exact=True)


def _sixes(ns):
    # states: run length 0 or 1
    p = Fraction(1, 6)
    return solve([[1 - (1 - p), -p], [-(1 - p), 1]], [1, 1])[0]


cost("two-sixes", "Two sixes in a row", "What is the expected value returned by `rolls(rng)`?", '''
def rolls(rng):
    n = run = 0
    while run < 2:
        n += 1
        if rng.randint(1, 6) == 6:
            run += 1
        else:
            run = 0
    return n
''', ["42", "36", "12", "72"],
     "With $p = 1/6$: $E_0 = 1 + pE_1 + (1-p)E_0$ and $E_1 = 1 + (1-p)E_0$, giving "
     "$E_0 = (1+p)/p^2 = 42$.",
     _sixes, [lambda: 42, lambda: 36, lambda: 12, lambda: 72], ((),), exact=True)


def _records(ns, n):
    perms = list(permutations(range(n)))
    return Fraction(sum(hits(lambda: ns["records"](p), 5) for p in perms), len(perms))


cost("records", "New records", "`a` is a uniformly random ordering of 5 distinct non-negative numbers. "
     "How often does line 5 run, on average?", '''
def records(a):
    best = -1
    for x in a:
        if x > best:
            best = x
''', ["137/60", "5/2", "2", "3"],
     "The $i$th element is a record with probability $1/i$, so the expectation is $H_5 = 1 + \\tfrac12 + "
     "\\dots + \\tfrac15 = \\tfrac{137}{60}$.",
     _records, [lambda n: Fraction(137, 60), lambda n: Fraction(5, 2), lambda n: 2, lambda n: 3], ((5,),),
     exact=True)

cost("three-way", "Three halves", BIG_O.format(2), '''
def f(n):
    if n <= 1:
        return 1
    return sum(f(n // 2) for _ in range(3))
''', ["Θ(n^1.585)", "Θ(n log n)", "Θ(n²)", "Θ(n³)"],
     "$T(n) = 3T(n/2) + O(1)$: the leaves dominate, $3^{\\log_2 n} = n^{\\log_2 3} \\approx n^{1.585}$.",
     _line("f", 2), [lambda n: n ** _lg(3), lambda n: n * _lg(n), lambda n: n * n, lambda n: n ** 3],
     tuple((2 ** k,) for k in range(4, 10)))


def _accept_calls(ns):
    # P(accept) = area of the quarter disc by the midpoint rule; two uniforms per try
    m = 20000
    area = sum(math.sqrt(1 - ((i + 0.5) / m) ** 2) for i in range(m)) / m
    return 2 / area


cost("disc", "Rejection sampling", "What is the expected number of calls to `rng.uniform`?", '''
def in_disc(rng):
    while True:
        x = rng.uniform(-1, 1)
        y = rng.uniform(-1, 1)
        if x*x + y*y <= 1:
            return x, y
''', ["8/π", "4/π", "π/2", "4"],
     "Each attempt succeeds with probability $\\pi/4$, so there are $4/\\pi$ attempts on average, at two "
     "calls each.",
     _accept_calls, [lambda: 8 / math.pi, lambda: 4 / math.pi, lambda: math.pi / 2, lambda: 4], ((),), exact=True)


def _heap_cmp(ns, n, k):
    c = [0]

    class V:
        def __init__(self, v):
            self.v = v

        def __lt__(self, o):
            c[0] += 1
            return self.v < o.v

        def __neg__(self):
            return V(-self.v)

    ns["smallest"]([V(i) for i in range(n, 0, -1)], k)
    return c[0]


cost("top-k", "Keeping the k smallest", "`xs` holds `n` numbers in decreasing order, and `1 < k < n/2`. "
     "How many comparisons are made?", '''
from heapq import heappush, heappushpop

def smallest(xs, k):
    h = []
    for x in xs:
        if len(h) < k:
            heappush(h, -x)
        else:
            heappushpop(h, -x)
    return h
''', ["Θ(n log k)", "Θ(n log n)", "Θ(nk)", "Θ(n + k log n)"],
     "Every new element beats the current $k$th smallest, so each step does an $O(\\log k)$ sift in a heap "
     "of size $k$.",
     _heap_cmp, [lambda n, k: n * _lg(k), lambda n, k: n * _lg(n), lambda n, k: n * k,
                 lambda n, k: n + k * _lg(n)],
     ((4000, 8), (4000, 64), (8000, 512), (16000, 32), (32000, 1024)))


def _copied(ns, n):
    c = [0]

    class L(list):
        def __getitem__(self, i):
            r = super().__getitem__(i)
            if isinstance(i, slice):
                c[0] += len(r)
                return L(r)
            return r

    old = sys.getrecursionlimit()
    sys.setrecursionlimit(max(old, n + 200))
    try:
        ns["total"](L(range(n)))
    finally:
        sys.setrecursionlimit(old)
    return c[0]


cost("slicing", "Recursing on a slice", "How many list elements are copied in total, for a list of "
     "length `n`?", '''
def total(a):
    if not a:
        return 0
    return a[0] + total(a[1:])
''', ["Θ(n²)", "Θ(n)", "Θ(n log n)", "Θ(1)"],
     "Each slice copies the whole tail: $(n-1) + (n-2) + \\dots + 0 = n(n-1)/2$.",
     _copied, [lambda n: n * n, lambda n: n, lambda n: n * _lg(n), lambda n: 1],
     ((50,), (100,), (200,), (400,)))

cost("binary-counter", "Binary counter", "`bits` starts as a long list of zeros. "
     + BIG_O.format(5), '''
def count(bits, n):
    for _ in range(n):
        i = 0
        while bits[i]:
            bits[i] = 0
            i += 1
        bits[i] = 1
''', ["Θ(n)", "Θ(n log n)", "Θ(log n)", "Θ(n²)"],
     "Bit $i$ is cleared once every $2^{i+1}$ increments, so the total is below "
     "$n(\\tfrac12 + \\tfrac14 + \\dots) = n$. Amortised $O(1)$ each.",
     lambda ns, n: hits(lambda: ns["count"]([0] * 40, n), 5),
     [lambda n: n, lambda n: n * _lg(n), lambda n: _lg(n), lambda n: n * n], NS)

cost("square-bound", "A square bound", BIG_O.format(5), '''
def f(n):
    i = 1
    while i * i < n:
        for _ in range(i):
            pass
        i += 1
''', ["Θ(n)", "Θ(√n)", "Θ(n√n)", "Θ(n²)"],
     "$i$ runs up to about $\\sqrt n$, and $\\sum_{i<\\sqrt n} i \\approx (\\sqrt n)^2/2 = n/2$.",
     _line("f", 5), [lambda n: n, lambda n: n ** 0.5, lambda n: n ** 1.5, lambda n: n * n], NS)


def _ruin(ns, k, top):
    n = top - 1
    a = [[Fraction(int(i == j)) - Fraction(int(abs(i - j) == 1), 2) for j in range(n)] for i in range(n)]
    return solve(a, [1] * n)[k - 1]


cost("ruin", "Gambler's ruin", "What is the expected value returned by `walk(3, 10, rng)`?", '''
def walk(x, top, rng):
    steps = 0
    while 0 < x < top:
        x += rng.choice((-1, 1))
        steps += 1
    return steps
''', ["21", "30", "9", "49"],
     "For a fair walk the expected exit time from $\\{1,\\dots,N-1\\}$ starting at $k$ is $k(N-k) = 3 "
     "\\times 7 = 21$.",
     _ruin, [lambda k, t: 21, lambda k, t: 30, lambda k, t: 9, lambda k, t: 49], ((3, 10),), exact=True)

cost("lattice", "Unmemoised paths", "How does the number of calls grow for `paths(n, n)`?", '''
def paths(i, j):
    if i == 0 or j == 0:
        return 1
    a = paths(i - 1, j)
    return a + paths(i, j - 1)
''', ["Θ(4ⁿ/√n)", "Θ(4ⁿ)", "Θ(2ⁿ)", "Θ(n²)"],
     "The leaves number $\\binom{2n}{n}$, and calls are $2\\binom{2n}{n} - 1 = \\Theta(4^n/\\sqrt n)$. "
     "Memoising would give $\\Theta(n^2)$.",
     lambda ns, n: hits(lambda: ns["paths"](n, n), 2),
     [lambda n: 4 ** n / n ** 0.5, lambda n: 4 ** n, lambda n: 2 ** n, lambda n: n * n],
     tuple((n,) for n in range(5, 10)))

BANK = {"output": OUTPUT, "bug": BUG, "blank": BLANK, "cost": COST}
