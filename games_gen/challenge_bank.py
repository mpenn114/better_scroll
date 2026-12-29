"""Problem bank for challenge.py.

Each idea is a `render(p)` (prompt, answer and worked solution, using the slick
method) paired with a `check(p)` that recomputes the answer from the statement
itself by enumeration, search or numerics. The two must never share a formula.
`validate` in challenge.py runs `check` against every puzzle it is given.
"""
import itertools
import math
from fractions import Fraction
from functools import lru_cache

IDEAS = {}


def idea(ident, level, subject, params, hint, wrong=None):
    """Register render/check. `check` is attached afterwards with @checks."""
    def wrap(render):
        IDEAS[ident] = {"id": ident, "level": level, "subject": subject, "params": params,
                        "hint": hint, "render": render, "check": None}
        return render
    return wrap


def checks(ident):
    def wrap(fn):
        IDEAS[ident]["check"] = fn
        return fn
    return wrap


def tex(v):
    """A number as inline TeX."""
    if isinstance(v, Fraction) and v.denominator != 1:
        sign = "-" if v < 0 else ""
        return rf"${sign}\frac{{{abs(v.numerator)}}}{{{v.denominator}}}$"
    return f"${int(v)}$"


def out(prompt, answer, solution, wrong=(), shown=None, listed=None):
    """`wrong`: plausible errors, best first. `shown`: {value: tex} overrides.
    `listed`: the five values in a fixed order, when ascending order would give the answer away."""
    return {"prompt": prompt, "answer": answer, "solution": solution, "wrong": list(wrong),
            "shown": shown or {}, "listed": listed}


def inner(v):
    """tex() without the dollars, for use inside a longer formula."""
    return tex(v).strip("$")


def digit_sum(n):
    return sum(map(int, str(n)))


def divisor_list(n):
    low = [d for d in range(1, math.isqrt(n) + 1) if n % d == 0]
    return sorted(set(low + [n // d for d in low]))


def bisect(f, lo, hi, steps=200):
    flo = f(lo)
    for _ in range(steps):
        mid = (lo + hi) / 2
        fm = f(mid)
        if (fm > 0) == (flo > 0):
            lo, flo = mid, fm
        else:
            hi = mid
    return (lo + hi) / 2


def solve_linear(a, b):
    """Gaussian elimination over Fractions."""
    n = len(b)
    m = [[Fraction(x) for x in row] + [Fraction(y)] for row, y in zip(a, b)]
    for c in range(n):
        piv = next(r for r in range(c, n) if m[r][c])
        m[c], m[piv] = m[piv], m[c]
        for r in range(n):
            if r != c and m[r][c]:
                k = m[r][c] / m[c][c]
                m[r] = [x - k * y for x, y in zip(m[r], m[c])]
    return [m[i][n] / m[i][i] for i in range(n)]


def newton(f, x, steps=60):
    """Newton's method with a numerical Jacobian, for small systems."""
    for _ in range(steps):
        fx = f(x)
        if max(map(abs, fx)) < 1e-11:
            return x
        jac = []
        for j in range(len(x)):
            y = list(x)
            y[j] += 1e-7
            jac.append([(u - v) / 1e-7 for u, v in zip(f(y), fx)])
        rows = [[jac[j][i] for j in range(len(x))] + [-fx[i]] for i in range(len(x))]
        n = len(x)
        for c in range(n):
            piv = max(range(c, n), key=lambda r: abs(rows[r][c]))
            rows[c], rows[piv] = rows[piv], rows[c]
            if abs(rows[c][c]) < 1e-14:
                return None
            for r in range(n):
                if r != c:
                    k = rows[r][c] / rows[c][c]
                    rows[r] = [u - k * v for u, v in zip(rows[r], rows[c])]
        x = [x[i] + rows[i][n] / rows[i][i] for i in range(n)]
    return x if max(map(abs, f(x))) < 1e-8 else None


def shoelace(*pts):
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]))) / 2


# =====================================================================  level 1

@idea("number-01", 1, "number", [8, 10, 12, 14, 15, 16],
      "In a square, what is true of every exponent in the prime factorisation?")
def factorial_square(n):
    f = math.factorial(n)
    odd, factors, m, p = 1, [], f, 2
    while m > 1:
        e = 0
        while m % p == 0:
            m, e = m // p, e + 1
        if e:
            factors.append(rf"{p}^{{{e}}}")
            if e % 2:
                odd *= p
        p += 1
    primes = [q for q in range(2, n + 1) if all(q % d for d in range(2, q))]
    return out(
        rf"What is the smallest positive integer $k$ such that $k \times {n}!$ is a perfect square?",
        odd,
        rf"${n}!={r' \cdot '.join(factors)}$. A square has every exponent even, so $k$ must supply exactly one "
        rf"of each prime whose exponent is odd, giving $k={odd}$.",
        [odd * 2 if odd % 2 else odd // 2, math.prod(q for q in primes if q > n / 2),
         math.prod(primes), odd * 3 if odd % 3 else odd // 3, odd * 5 if odd % 5 else odd // 5])


@checks("number-01")
def _(n):
    f = math.factorial(n)
    return next(k for k in itertools.count(1) if math.isqrt(k * f) ** 2 == k * f)


@idea("digits-02", 1, "digits", [7, 9, 12, 15, 20, 25],
      "Write the number as $10^n-1$ and expand before adding any digits.")
def repunit_square(n):
    return out(
        rf"Let $N$ be the number made of ${n}$ nines, $N=99\ldots9$. What is the sum of the digits of $N^2$?",
        9 * n,
        rf"$N=10^{{{n}}}-1$, so $N^2=10^{{{2 * n}}}-2\cdot10^{{{n}}}+1$. Written out this is ${n - 1}$ nines, "
        rf"an $8$, ${n - 1}$ zeros and a $1$. The sum is $9\times{n - 1}+8+1={9 * n}$.",
        [18 * n, 9 * n - 9, 9 * n + 9, 9 * n - 1, 81 * n])


@checks("digits-02")
def _(n):
    return digit_sum(int("9" * n) ** 2)


@idea("counting-03", 1, "combinatorics", [(3, 1), (4, 1), (3, -1), (4, -1), (5, 1), (5, -1)],
      "Once you know which digits are used, how many ways are there to order them?")
def monotone(p):
    k, way = p
    word = {3: "three", 4: "four", 5: "five"}[k]
    down = way < 0
    pool = 10 if down else 9
    ans = math.comb(pool, k)
    rule = "smaller" if down else "larger"
    why = (r"The digits may be any of $0$ to $9$ (a $0$ can only come last, never first)" if down else
           r"A $0$ cannot appear (it would have to come first), so the digits come from $1$ to $9$")
    return out(
        rf"In how many {word}-digit positive integers is every digit after the first strictly {rule} than the digit "
        rf"just before it?",
        ans,
        rf"{why}. Every choice of ${k}$ different digits can be arranged in exactly one valid order, so the "
        rf"count is $\binom{{{pool}}}{{{k}}}={ans}$.",
        [math.comb(19 - pool, k), math.comb(pool - 1, k), math.comb(pool, k - 1), math.perm(pool, k) // 2,
         math.comb(pool + 1, k)])


@checks("counting-03")
def _(p):
    k, way = p
    return sum(all((int(b) - int(a)) * way > 0 for a, b in zip(str(n), str(n)[1:]))
               for n in range(10 ** (k - 1), 10 ** k))


@idea("geometry-04", 1, "geometry", [(5, 9, 11), (4, 10, 13), (8, 6, 7), (12, 20, 15), (9, 14, 16), (6, 5, 10)],
      "Compare the two triangles on opposite sides: what do their heights add up to?")
def rectangle_areas(p):
    a, b, c = p
    d = a + c - b
    return out(
        rf"A point $P$ lies inside a rectangle $ABCD$. The triangles $PAB$, $PBC$ and $PCD$ have areas ${a}$, "
        rf"${b}$ and ${c}$ respectively. What is the area of triangle $PDA$?",
        d,
        rf"$PAB$ and $PCD$ stand on equal opposite sides and their heights add to the other side, so together "
        rf"they make half the rectangle. The same holds for $PBC$ and $PDA$. So ${a}+{c}={b}+[PDA]$, giving "
        rf"$[PDA]={d}$.",
        [b + c - a, a + b - c, a + b + c, (a + c) // 2, d + 2, d - 2])


@checks("geometry-04")
def _(p):
    a, b, c = p
    found = []
    height = 2 * (a + c)  # AB = 1 then forces height 2(a + c)
    for width in (1.0, 3.7):
        h = height / width
        y = 2 * a / width
        x = width - 2 * b / h
        A, B, C, D, P = (0, 0), (width, 0), (width, h), (0, h), (x, y)
        assert 0 < x < width and 0 < y < h
        assert math.isclose(shoelace(P, A, B), a) and math.isclose(shoelace(P, B, C), b)
        assert math.isclose(shoelace(P, C, D), c)
        found.append(shoelace(P, D, A))
    assert math.isclose(*found)
    return round(found[0], 6)


@idea("algebra-05", 1, "algebra", [21, 31, 45, 58, 72, 99],
      "Pair the outer two factors together, and the inner two.")
def four_consecutive(n):
    ans = n * (n + 3) + 1
    return out(
        rf"What is the value of $\sqrt{{{n}\times{n + 1}\times{n + 2}\times{n + 3}+1}}$?",
        ans,
        rf"With $m={n}\times{n + 3}={n * (n + 3)}$ we have ${n + 1}\times{n + 2}=m+2$. The expression under the "
        rf"root is $m(m+2)+1=(m+1)^2$, so the answer is ${ans}$.",
        [ans - 1, ans + 1, ans - 2, (n + 1) ** 2, (n + 2) ** 2, ans + 2])


@checks("algebra-05")
def _(n):
    v = n * (n + 1) * (n + 2) * (n + 3) + 1
    r = math.isqrt(v)
    assert r * r == v
    return r


# Five (base, exponent) pairs per instance, in the order shown; the exponents share a large factor.
POWERS = [((5, 36), (2, 72), (3, 48), (11, 24), (123, 12)),
          ((3, 48), (2, 84), (5, 36), (126, 12), (11, 24)),
          ((2, 70), (5, 30), (3, 50), (15, 20), (240, 10)),
          ((2, 75), (31, 15), (3, 45), (6, 30), (5, 30)),
          ((3, 60), (6, 36), (15, 24), (250, 12), (2, 96)),
          ((2, 100), (3, 80), (10, 40), (4, 60), (99, 20))]


@idea("inequality-06", 1, "inequalities", POWERS,
      "Give all five the same exponent.")
def largest_power(p):
    g = math.gcd(*[e for _, e in p])
    reduced = [b ** (e // g) for b, e in p]
    values = [b ** e for b, e in p]
    shown = {v: rf"${b}^{{{e}}}$" for v, (b, e) in zip(values, p)}
    listed = ",\\ ".join(rf"{b}^{{{e}}}" for b, e in p)
    rewritten = ",\\ ".join(rf"{r}^{{{g}}}" for r in reduced)
    best = max(values)
    return out(
        rf"Which of these numbers is the largest? ${listed}$",
        best,
        rf"Every exponent is a multiple of ${g}$, so in order the five numbers are ${rewritten}$. With equal "
        rf"exponents the largest base wins: ${max(reduced)}$, which belongs to {shown[best]}.",
        shown=shown, listed=values)


@checks("inequality-06")
def _(p):
    return max((e * math.log(b), b ** e) for b, e in p)[1]


@idea("logic-07", 1, "logic", [9, 12, 15, 18],
      "Look at one knight and work out who must sit on each side of them.")
def round_table(n):
    return out(
        rf"${n}$ people sit round a table. Each is a knight, who always tells the truth, or a knave, who always "
        rf"lies. Every one of them says: 'Exactly one of my two neighbours is a knave.' At least one is a knight. "
        rf"How many knights are there?",
        2 * n // 3,
        rf"A knight has one knight neighbour and one knave neighbour, so knights come in adjacent pairs. A "
        rf"knave's neighbours must therefore be two knights or two knaves; a knave next to a pair of knights has "
        rf"a knight neighbour, so has two. The table repeats KKN, giving $\frac23\times{n}={2 * n // 3}$ knights.",
        [n // 3, n // 2, n - 1, 2 * n // 3 + 1, 2 * n // 3 - 1, n])


@checks("logic-07")
def _(n):
    counts = set()
    for mask in range(1, 1 << n):
        k = [(mask >> i) & 1 for i in range(n)]
        if all(((2 - k[i - 1] - k[(i + 1) % n]) == 1) == bool(k[i]) for i in range(n)):
            counts.add(sum(k))
    assert len(counts) == 1
    return counts.pop()


@idea("probability-08", 1, "probability", [2, 3, 4, 5, 6],
      "It is easier to find the chance that every score is at most some value.")
def dice_maximum(k):
    ans = Fraction(k ** 3 - (k - 1) ** 3, 216)
    return out(
        rf"Three fair six-sided dice are rolled. What is the probability that the largest score showing is "
        rf"exactly ${k}$?",
        ans,
        rf"$P(\max\le m)=(m/6)^3$. Subtracting the chance that all are at most ${k - 1}$ gives "
        rf"$\frac{{{k}^3-{k - 1}^3}}{{216}}=\frac{{{k ** 3 - (k - 1) ** 3}}}{{216}}{'' if ans.denominator == 216 else '=' + inner(ans)}$.",
        [Fraction(3 * k * k, 216), Fraction(k ** 3, 216), Fraction(3 * (k - 1) ** 2, 216), Fraction(1, 6),
         Fraction(1, 2), Fraction(k, 6), ans / 2, ans * 2, ans + Fraction(1, 36)])


@checks("probability-08")
def _(k):
    rolls = list(itertools.product(range(1, 7), repeat=3))
    return Fraction(sum(max(r) == k for r in rolls), len(rolls))


@idea("sequence-09", 1, "sequences", [2, 3, 4, 5, 7, 9],
      "Work out the first few terms and wait.")
def mobius_cycle(a):
    terms = [Fraction(a)]
    for _ in range(3):
        terms.append((terms[-1] - 1) / (terms[-1] + 1))
    n = 2027
    ans = terms[(n - 1) % 4]
    listed = ", ".join(tex(t).strip("$") for t in terms)
    return out(
        rf"A sequence has $u_1={a}$ and $u_{{n+1}}=\dfrac{{u_n-1}}{{u_n+1}}$ for $n\ge 1$. "
        rf"What is $u_{{{n}}}$?",
        ans,
        rf"The first terms are ${listed}$, and then $u_5={a}$ again, so the period is $4$. As "
        rf"${n}\equiv {n % 4}\pmod 4$, we get $u_{{{n}}}=u_{n % 4 or 4}$, namely {tex(ans)}.",
        [t for t in terms if t != ans] + [-ans, 1 / ans, Fraction(1, a)])


@checks("sequence-09")
def _(a):
    u = Fraction(a)
    for _ in range(2026):
        u = (u - 1) / (u + 1)
    return u


@idea("invariant-10", 1, "invariants", [20, 30, 40, 50, 100],
      "What happens to the total of the numbers on the board at each step?")
def board_sum(n):
    ans = n * (n + 1) // 2 - (n - 1)
    return out(
        rf"The integers from $1$ to ${n}$ are written on a board. Repeatedly, two numbers $a$ and $b$ are rubbed "
        rf"out and $a+b-1$ is written instead, until one number is left. What is it?",
        ans,
        rf"Each step lowers the total by exactly $1$. There are ${n - 1}$ steps and the starting total is "
        rf"${n * (n + 1) // 2}$, so the last number is ${n * (n + 1) // 2}-{n - 1}={ans}$ whatever the order.",
        [ans - 1, n * (n + 1) // 2 - n // 2, n * (n + 1) // 2, ans + 1, n * (n + 1) // 2 - 1])


@checks("invariant-10")
def _(n):
    import random
    results = set()
    for seed in range(5):
        r = random.Random(seed)
        xs = list(range(1, n + 1))
        while len(xs) > 1:
            a = xs.pop(r.randrange(len(xs)))
            b = xs.pop(r.randrange(len(xs)))
            xs.append(a + b - 1)
        results.add(xs[0])
    assert len(results) == 1
    return results.pop()


@idea("number-11", 1, "number", [200, 500, 1000, 2000, 5000],
      "Divisors usually pair up. When does one have no partner?")
def odd_divisors(n):
    total = math.isqrt(n)
    ans = (total + 1) // 2
    return out(
        rf"How many positive integers less than or equal to ${n}$ are odd and have an odd number of positive "
        rf"divisors?",
        ans,
        rf"Divisors pair as $d$ and $m/d$, so only squares have an odd number of them. The odd squares up to "
        rf"${n}$ are $1^2,3^2,\ldots$ with root at most ${total}$, which makes ${ans}$ of them.",
        [total, total - ans - 1, ans + 1, n // 2, ans - 1, ans + 2])


@checks("number-11")
def _(n):
    count = [0] * (n + 1)
    for d in range(1, n + 1):
        for m in range(d, n + 1, d):
            count[m] += 1
    return sum(count[m] % 2 for m in range(1, n + 1, 2))


@idea("geometry-12", 1, "geometry", [6, 8, 10, 14, 16, 24],
      "Join the centre to the point of contact and to one end of the chord.")
def annulus(length):
    h = length // 2
    ans = h * h
    pi = lambda v: rf"${v}\pi$"
    wrong = [length ** 2, 2 * ans, ans // 2, 4 * ans // 3, length, 2 * length]
    return out(
        rf"Two circles have the same centre. A chord of the larger circle has length ${length}$ and touches the "
        rf"smaller circle. What is the area of the ring between the two circles?",
        ans,
        rf"The radius to the point of contact is perpendicular to the chord and bisects it. So $R^2-r^2={h}^2$, "
        rf"and the ring has area $\pi(R^2-r^2)={ans}\pi$, whatever the individual radii.",
        wrong, {v: pi(v) for v in [ans, *wrong, *range(1, 2 * ans + 40)]})


@checks("geometry-12")
def _(length):
    areas = []
    for r in (1.0, 9.5):
        # the chord lies on y = r; find the outer radius that gives it the stated length
        big = bisect(lambda s: 2 * math.sqrt(max(s * s - r * r, 0)) - length, r, r + length)
        areas.append((math.pi * big * big - math.pi * r * r) / math.pi)
    assert math.isclose(*areas, rel_tol=1e-9)
    return round(areas[0], 6)


@idea("sequence-13", 1, "sequences", [10, 20, 25, 40, 50, 99],
      "Factorise each bracket as a difference of two squares.")
def telescoping(n):
    ans = Fraction(n + 1, 2 * n)
    return out(
        rf"What is the value of $\left(1-\dfrac{{1}}{{2^2}}\right)\left(1-\dfrac{{1}}{{3^2}}\right)\cdots"
        rf"\left(1-\dfrac{{1}}{{{n}^2}}\right)$?",
        ans,
        rf"Each factor is $\frac{{k-1}}{{k}}\cdot\frac{{k+1}}{{k}}$. The first fractions multiply to "
        rf"$\frac1{{{n}}}$ and the second to $\frac{{{n + 1}}}{{2}}$, giving $\frac{{{n + 1}}}{{{2 * n}}}$.",
        [Fraction(1, n), Fraction(1, 2), Fraction(n + 1, n), Fraction(n - 1, 2 * n), Fraction(n + 2, 2 * n),
         Fraction(1, 4), Fraction(3, 4), Fraction(2, n + 1)])


@checks("sequence-13")
def _(n):
    return math.prod((1 - Fraction(1, k * k) for k in range(2, n + 1)), start=Fraction(1))


@idea("digits-14", 1, "digits", [2, 3, 4, 5, 6, 7],
      "Write the number as $100a+10b+c$ and subtract its reversal.")
def reversal(k):
    ans = (10 - k) * 10
    return out(
        rf"A three-digit number is reversed (for example $250$ becomes $052=52$). For how many three-digit "
        rf"numbers is the original exactly ${99 * k}$ more than its reversal?",
        ans,
        rf"$\overline{{abc}}-\overline{{cba}}=99(a-c)$, so we need $a-c={k}$ with $1\le a\le 9$. That allows "
        rf"$c=0,\ldots,{9 - k}$ (${10 - k}$ choices) and any of $10$ digits $b$, so ${ans}$ numbers.",
        [(9 - k) * 10, (10 - k) * 9, (9 - k) * 9, 10 - k, (11 - k) * 10, ans + 10 - k])


@checks("digits-14")
def _(k):
    return sum(n - int(str(n)[::-1]) == 99 * k for n in range(100, 1000))


@idea("logic-15", 1, "logic", [8, 10, 12, 14, 16],
      "If one of these statements is true, what about the statements making weaker claims?")
def at_least_liars(n):
    return out(
        rf"There are ${n}$ cards. For each $k$ from $1$ to ${n}$, card number $k$ reads: 'At least $k$ of these "
        rf"cards carry a false statement.' Each statement is either true or false. How many are false?",
        n // 2,
        rf"If card $k$ is true then so are all earlier ones, so the true cards are numbers $1$ to $t$. There "
        rf"are $L={n}-t$ false cards, and card $k$ is true exactly when $k\le L$. Hence $t=L$, so $L={n // 2}$.",
        [n // 2 - 1, n // 2 + 1, n - 1, 1, n, 0])


@checks("logic-15")
def _(n):
    counts = set()
    for mask in range(1 << n):
        liars = n - bin(mask).count("1")
        if all(bool((mask >> (k - 1)) & 1) == (liars >= k) for k in range(1, n + 1)):
            counts.add(liars)
    assert len(counts) == 1
    return counts.pop()


@idea("counting-16", 1, "combinatorics", [(5, 3), (6, 3), (7, 3), (6, 4), (7, 4), (8, 3)],
      "Choose which couples are represented before choosing the people.")
def no_couples(p):
    n, k = p
    ans = math.comb(n, k) * 2 ** k
    word = {3: "three", 4: "four"}[k]
    return out(
        rf"From ${n}$ married couples, a group of {word} people is to be chosen containing no married couple. "
        rf"In how many ways can this be done?",
        ans,
        rf"Pick the ${k}$ couples represented, then one person from each: "
        rf"$\binom{{{n}}}{{{k}}}\times 2^{{{k}}}={math.comb(n, k)}\times{2 ** k}={ans}$.",
        [math.comb(2 * n, k), math.comb(n, k), math.comb(n, k) * k * 2, ans * math.factorial(k),
         math.comb(2 * n, k) - n, math.comb(2 * n, k) - n * (2 * n - 2), ans // 2])


@checks("counting-16")
def _(p):
    n, k = p
    return sum(len({i // 2 for i in c}) == k for c in itertools.combinations(range(2 * n), k))


# =====================================================================  level 2

@idea("number-17", 2, "number", [(12, 3, 7), (31, 19, 1), (10, 9, 2), (20, 17, 3), (15, 8, 5), (6, 5, 4)],
      "How are the divisors of $N^2$ arranged around $N$ itself?")
def square_divisors(p):
    a, b, _ = p
    d_sq = (2 * a + 1) * (2 * b + 1)
    d_n = (a + 1) * (b + 1)
    below = (d_sq - 1) // 2
    ans = below - (d_n - 1)
    return out(
        rf"Let $N=2^{{{a}}}\cdot 3^{{{b}}}$. How many positive divisors of $N^2$ are less than $N$ but do not "
        rf"divide $N$?",
        ans,
        rf"$N^2$ has $({2 * a}+1)({2 * b}+1)={d_sq}$ divisors, which pair as $d$ and $N^2/d$ around $N$, so "
        rf"${below}$ lie below $N$. These include the ${d_n - 1}$ divisors of $N$ other than $N$. The answer is "
        rf"${below}-{d_n - 1}={ans}$.",
        [below, ans - 1, ans + 1, below - d_n + 0, d_sq - d_n, a * b + a, 2 * a * b])


@checks("number-17")
def _(p):
    a, b, _ = p
    n = 2 ** a * 3 ** b
    divs = [2 ** i * 3 ** j for i in range(2 * a + 1) for j in range(2 * b + 1)]
    assert all(n * n % d == 0 for d in divs)
    return sum(d < n and n % d != 0 for d in divs)


@idea("number-18", 2, "number", [(12, 3), (20, 4), (30, 6), (45, 3), (60, 6), (24, 4)],
      "Divide the polynomial: only a constant remainder has to be divisible.")
def quotient_integer(p):
    k, c = p
    r = c * c + k
    divs = [d for d in divisor_list(r) if d > c]
    ans = len(divs)
    all_d = len(divisor_list(r))
    return out(
        rf"For how many positive integers $n$ is $\dfrac{{n^2+{k}}}{{n+{c}}}$ an integer?",
        ans,
        rf"$n^2+{k}=(n+{c})(n-{c})+{r}$, so we need $n+{c}$ to divide ${r}$. Since $n\ge1$, we count divisors of "
        rf"${r}$ greater than ${c}$: they are ${', '.join(map(str, divs))}$, giving ${ans}$.",
        [all_d, ans + 1, ans - 1, all_d - 1, all_d * 2 - 1, ans + 2])


@checks("number-18")
def _(p):
    k, c = p
    return sum((n * n + k) % (n + c) == 0 for n in range(1, c * c + k + 1))


@idea("digits-19", 2, "digits", [(4, 11), (4, 12), (4, 14), (4, 10), (5, 11), (3, 12)],
      "Count solutions in non-negative integers first, then remove those with a 'digit' of ten or more.")
def digit_sum_count(p):
    n, s = p

    def bars(t):
        return math.comb(t + n - 1, n - 1) if t >= 0 else 0
    free = bars(s)
    ans = free - n * bars(s - 10)
    word = {3: "one thousand", 4: "ten thousand", 5: "one hundred thousand"}[n]
    return out(
        rf"How many positive integers less than {word} have digits adding up to ${s}$?",
        ans,
        rf"Pad to ${n}$ digits. Ignoring the limit of $9$ there are $\binom{{{s + n - 1}}}{{{n - 1}}}={free}$ "
        rf"solutions. A digit $\ge10$ can occur in only one place; subtracting $10$ from it gives "
        rf"$\binom{{{s - 10 + n - 1}}}{{{n - 1}}}={bars(s - 10)}$ for each of ${n}$ places. So the count is "
        rf"${free}-{n}\times{bars(s - 10)}={ans}$.",
        [free, free - bars(s - 10), free - n * bars(s - 9), ans - n, ans + n, free - 2 * n * bars(s - 10)])


@checks("digits-19")
def _(p):
    n, s = p
    return sum(digit_sum(m) == s for m in range(1, 10 ** n))


@idea("counting-20", 2, "combinatorics", [(10, 3), (12, 4), (15, 3), (12, 3), (14, 5), (20, 3)],
      "Treat a particular seat separately: either it is taken or it is not.")
def round_seats(p):
    n, k = p
    ans = n * math.comb(n - k, k) // (n - k)
    word = {3: "three", 4: "four", 5: "five"}[k]
    return out(
        rf"A round table has ${n}$ numbered seats. In how many ways can a set of {word} seats be chosen so that "
        rf"no two chosen seats are next to each other?",
        ans,
        rf"If seat $1$ is taken, seats ${n}$ and $2$ are barred and we need ${k - 1}$ non-adjacent seats in a "
        rf"row of ${n - 3}$: $\binom{{{n - k - 1}}}{{{k - 1}}}$. If not, we need ${k}$ in a row of ${n - 1}$: "
        rf"$\binom{{{n - k}}}{{{k}}}$. Total ${math.comb(n - k - 1, k - 1)}+{math.comb(n - k, k)}={ans}$.",
        [math.comb(n - k + 1, k), math.comb(n - k, k), math.comb(n - k - 1, k - 1),
         math.comb(n, k) - n * math.comb(n - 2, k - 2), ans + n, ans - n])


@checks("counting-20")
def _(p):
    n, k = p
    return sum(all((x + 1) % n not in c for x in c) for c in map(set, itertools.combinations(range(n), k)))


@idea("geometry-21", 2, "geometry", [(4, 4), (16, 16), (9, 36), (36, 36), (25, 100), (64, 64)],
      "First find the horizontal distance between the points of contact of two touching circles.")
def kissing(p):
    r1, r2 = p
    a, b = math.isqrt(r1), math.isqrt(r2)
    ans = Fraction(r1 * r2, (a + b) ** 2)
    return out(
        rf"Two circles of radii ${r1}$ and ${r2}$ touch each other externally, and both touch a straight line on "
        rf"the same side. A small circle fits in the gap, touching both circles and the line. What is its radius?",
        ans,
        rf"Touching circles of radii $x,y$ on a line have contact points $2\sqrt{{xy}}$ apart. So "
        rf"$2\sqrt{{{r1}r}}+2\sqrt{{{r2}r}}=2\sqrt{{{r1}\cdot{r2}}}$, whence "
        rf"$\sqrt r=\frac{{{a * b}}}{{{a + b}}}$ and $r={inner(ans)}$.",
        [Fraction(r1 * r2, r1 + r2), Fraction(a * b, a + b), ans / 2, ans * 2, Fraction(min(r1, r2), 2),
         ans + 1, ans - Fraction(1, 2), ans * 4, Fraction(min(r1, r2), 3)])


@checks("geometry-21")
def _(p):
    r1, r2 = p
    d = math.sqrt((r1 + r2) ** 2 - (r1 - r2) ** 2)  # centres (0, r1) and (d, r2) touch

    def equations(v):
        x, r = v
        return [math.hypot(x, r - r1) - (r + r1), math.hypot(x - d, r - r2) - (r + r2)]
    x, r = newton(equations, [d / 2, min(r1, r2) / 4])
    assert 0 < x < d and 0 < r < min(r1, r2)
    return Fraction(r).limit_denominator(2000)


@idea("geometry-22", 2, "geometry", [(1, 2, 3), (2, 3, 4), (3, 4, 5), (2, 2, 5), (1, 4, 4), (3, 5, 7)],
      "Split the triangle into three, each with the point as a vertex, and add the areas.")
def viviani(p):
    s = sum(p)
    surd = lambda v: rf"${tex(v).strip('$')}\sqrt{{3}}$" if v != 1 else r"$\sqrt{3}$"
    ans = Fraction(s * s, 3)
    wrong = [Fraction(s * s, 4), Fraction(4 * s * s, 9), Fraction(s * s, 6), Fraction(2 * s * s, 3),
             Fraction(s * s), Fraction(sum(x * x for x in p)), Fraction(s * s, 2), Fraction(s * s, 12)]
    shown = {v * math.sqrt(3): surd(v) for v in [ans, *wrong]}
    return out(
        rf"A point inside an equilateral triangle is at perpendicular distances ${p[0]}$, ${p[1]}$ and ${p[2]}$ "
        rf"from the three sides. What is the area of the triangle?",
        ans * math.sqrt(3),
        rf"Joining the point to the vertices gives area $\tfrac12 s({p[0]}+{p[1]}+{p[2]})={s}s/2$, where $s$ is "
        rf"the side. This equals $\frac{{\sqrt3}}{{4}}s^2$, so $s=\frac{{{2 * s}}}{{\sqrt3}}$ and the area is "
        rf"{surd(ans)}.",
        [v * math.sqrt(3) for v in wrong], shown)


@checks("geometry-22")
def _(p):
    d1, d2, d3 = p

    def third(s):
        h = s * math.sqrt(3) / 2
        # base on y = 0, distance d2 from the left side (through the origin at 60 degrees)
        x = (d2 + d1 * 0.5) / (math.sqrt(3) / 2)
        # distance from the right side, the line from (s, 0) to (s/2, h)
        return (math.sqrt(3) / 2) * (s - x) - 0.5 * d1 - d3, h
    s = bisect(lambda t: third(t)[0], 0.1, 10 * (d1 + d2 + d3))
    return s * s * math.sqrt(3) / 4


@idea("algebra-23", 2, "algebra", [(1, 2, 3), (2, 3, 5), (3, 4, 7), (1, 4, 9), (2, 5, 8), (4, 6, 9)],
      "Add one to both sides of each equation and factorise.")
def abc_system(p):
    a, b, c = p
    u, v, w = a + 1, b + 1, c + 1
    P, Q, R = u * v - 1, v * w - 1, w * u - 1
    ans = a + b + c
    return out(
        rf"Positive real numbers $a,b,c$ satisfy $ab+a+b={P}$, $bc+b+c={Q}$ and $ca+c+a={R}$. "
        rf"What is $a+b+c$?",
        ans,
        rf"Adding $1$ gives $(a+1)(b+1)={P + 1}$, $(b+1)(c+1)={Q + 1}$, $(c+1)(a+1)={R + 1}$. The product of "
        rf"all three is $({u * v * w})^2$, so $a+1={u}$, $b+1={v}$, $c+1={w}$ and $a+b+c={ans}$.",
        [ans + 3, ans - 1, ans + 1, a * b * c, ans + 2, ans - 2])


@checks("algebra-23")
def _(p):
    a, b, c = p
    target = [a * b + a + b, b * c + b + c, c * a + c + a]

    def equations(v):
        x, y, z = v
        return [x * y + x + y - target[0], y * z + y + z - target[1], z * x + z + x - target[2]]
    sums = set()
    for start in ([1, 1, 1], [2, 4, 6], [8, 3, 2], [5, 5, 5]):
        root = newton(equations, [float(s) for s in start])
        if root and min(root) > 0:
            sums.add(round(sum(root), 6))
    assert len(sums) == 1
    return sums.pop()


@idea("inequality-24", 2, "inequalities", [(4, 9), (1, 16), (9, 16), (4, 25), (1, 9), (16, 25)],
      "Expand, then use the inequality between the arithmetic and geometric means.")
def am_gm(p):
    a, b = p
    ra, rb = math.isqrt(a), math.isqrt(b)
    ans = (ra + rb) ** 2
    return out(
        rf"What is the minimum value of $\dfrac{{(x+{a})(x+{b})}}{{x}}$ for real $x>0$?",
        ans,
        rf"The expression is $x+\frac{{{a * b}}}{{x}}+{a + b}$, and $x+\frac{{{a * b}}}{{x}}\ge 2\sqrt{{{a * b}}}="
        rf"{2 * ra * rb}$, with equality at $x={ra * rb}$. The minimum is ${2 * ra * rb}+{a + b}={ans}$.",
        [a + b, 4 * ra * rb, 2 * (a + b), ans - ra * rb, ans + ra * rb, (a + 1) * (b + 1)])


@checks("inequality-24")
def _(p):
    a, b = p
    f = lambda x: (x + a) * (x + b) / x
    lo, hi = 1e-3, 1e4
    for _ in range(300):
        m1, m2 = lo + (hi - lo) / 3, hi - (hi - lo) / 3
        lo, hi = (lo, m2) if f(m1) < f(m2) else (m1, hi)
    return round(f(lo), 6)


@idea("inequality-25", 2, "inequalities", [15, 17, 19, 21, 23, 25],
      "The longest side must be less than half the perimeter. Then count by the longest side.")
def triangles(n):
    ans = sum(1 for c in range(math.ceil(n / 3), (n - 1) // 2 + 1)
              for b in range(math.ceil((n - c) / 2), c + 1))
    rows = ", ".join(rf"{c}:{c - math.ceil((n - c) / 2) + 1}"
                     for c in range(math.ceil(n / 3), (n - 1) // 2 + 1))
    return out(
        rf"How many different (non-congruent) triangles have positive integer side lengths and perimeter ${n}$?",
        ans,
        rf"Let the longest side be $c$; the triangle inequality gives ${n}/3\le c<{n}/2$. For each such $c$, "
        rf"count pairs $a\le b\le c$ with $a+b={n}-c$. Writing $c$:count, we get ${rows}$. Total ${ans}$.",
        [ans + 1, ans - 1, ans + 2, ans - 2, round((n + 3) ** 2 / 36), n // 2, 2 * ans])


@checks("inequality-25")
def _(n):
    return sum(a <= b <= c and a + b > c and a + b + c == n
               for a in range(1, n) for b in range(1, n) for c in range(1, n))


@idea("function-26", 2, "functions", [(2, 3), (3, 2), (5, 2), (4, 3), (6, 5), (7, 3)],
      "Apply $x\\mapsto 1/(1-x)$ repeatedly. Where do you end up?")
def cyclic_function(p):
    a, k = p
    x0 = Fraction(a)
    x1 = 1 / (1 - x0)
    x2 = 1 / (1 - x1)
    s0, s1, s2 = k * x0, k * x1, k * x2
    ans = (s0 - s1 + s2) / 2
    return out(
        rf"A function $f$ satisfies $f(x)+f\left(\dfrac{{1}}{{1-x}}\right)={k}x$ for every real $x$ other than "
        rf"$0$ and $1$. What is $f({a})$?",
        ans,
        rf"The map $x\mapsto 1/(1-x)$ has period $3$: ${a}\to {tex(x1).strip('$')}\to {tex(x2).strip('$')}\to {a}$. "
        rf"Calling the values of $f$ there $p,q,r$: $p+q={tex(s0).strip('$')}$, $q+r={tex(s1).strip('$')}$, "
        rf"$r+p={inner(s2)}$. So $p=\tfrac12[(p+q)-(q+r)+(r+p)]={inner(ans)}$.",
        [(s0 + s1 - s2) / 2, (s0 + s1 + s2) / 2, (-s0 + s1 + s2) / 2, Fraction(k * a), Fraction(k * a, 2),
         ans + 1, ans - 1, -ans])


@checks("function-26")
def _(p):
    a, k = p
    xs = [Fraction(a)]
    while 1 / (1 - xs[-1]) not in xs:
        xs.append(1 / (1 - xs[-1]))
    n = len(xs)
    matrix = [[(j == i) + (j == xs.index(1 / (1 - x))) for j in range(n)] for i, x in enumerate(xs)]
    return solve_linear(matrix, [k * x for x in xs])[0]


@idea("logic-27", 2, "logic", [(20, 3), (30, 4), (24, 5), (36, 2), (42, 6), (40, 7)],
      "Look at the gap from one knight to the next: how short can it be, and how long?")
def circle_claims(p):
    n, k = p
    ans = n // (k + 1)
    return out(
        rf"${n}$ people stand in a circle. Each is a knight (always truthful) or a knave (always lying). Every one "
        rf"says: 'The next ${k}$ people clockwise from me are all knaves.' How many knights are there?",
        ans,
        rf"There is a knight, or else every statement would be true. Put one in place $0$: places $1$ to ${k}$ are "
        rf"knaves. The knave in place $1$ is lying, so there is a knight in places $2$ to ${k + 1}$, and it can "
        rf"only be in place ${k + 1}$. So knights recur every ${k + 1}$ places, giving ${n}/{k + 1}={ans}$.",
        [ans + 1, ans - 1, n // k, n - ans, k, n // (k + 2), 0])


@checks("logic-27")
def _(p):
    n, k = p
    totals = set()
    # walk anticlockwise: a person's truth depends only on the k people already placed
    for start in itertools.product((0, 1), repeat=k):
        states = {(start, sum(start))}
        for _ in range(n - k):
            states = {((v,) + w[:-1], c + v) for w, c in states for v in (0, 1) if bool(v) == (not any(w))}
        for w, c in states:
            # close the circle: check the k people placed first
            window, ok = w, True
            for v in reversed(start):
                ok = ok and bool(v) == (not any(window))
                window = (v,) + window[:-1]
            if ok:
                totals.add(c)
    assert len(totals) == 1
    return totals.pop()


@idea("probability-28", 2, "probability", [(52, 4), (52, 13), (40, 4), (30, 5), (20, 3), (48, 6)],
      "Think about the gaps that the special cards cut the rest of the pack into.")
def first_special(p):
    n, k = p
    ans = Fraction(n + 1, k + 1)
    return out(
        rf"A shuffled pack of ${n}$ cards includes ${k}$ cards marked with a star. Cards are turned over one at a "
        rf"time. What is the expected number turned over up to and including the first starred card?",
        ans,
        rf"The ${k}$ starred cards split the other ${n - k}$ cards into ${k + 1}$ gaps which, by symmetry, have the "
        rf"same expected size $\frac{{{n - k}}}{{{k + 1}}}$. Adding the starred card itself gives "
        rf"$\frac{{{n - k}}}{{{k + 1}}}+1={inner(ans)}$.",
        [Fraction(n, k), Fraction(n - k, k + 1), Fraction(n, k + 1), Fraction(n + 1, k), Fraction(n, 2 * k),
         ans + 1, ans - Fraction(1, 2), ans * 2])


@checks("probability-28")
def _(p):
    n, k = p
    # P(first joker is later than t) = chance that the first t cards hold no joker
    total, alive = Fraction(0), Fraction(1)
    for t in range(n - k + 1):
        total += alive
        alive *= Fraction(n - k - t, n - t)
    return total


@idea("sequence-29", 2, "sequences", [(1, 50), (2, 40), (3, 29), (5, 99), (1, 99), (4, 79)],
      "Subtract the statement for $n-1$ from the statement for $n$.")
def mean_sequence(p):
    c, n = p
    ans = Fraction(2 * c, n * (n + 1))
    return out(
        rf"A sequence has $a_1={c}$, and for every $n\ge2$ the sum of its first $n$ terms is $n^2a_n$. "
        rf"What is $a_{{{n}}}$?",
        ans,
        rf"$n^2a_n-(n-1)^2a_{{n-1}}=a_n$ gives $a_n=\frac{{n-1}}{{n+1}}a_{{n-1}}$. The product telescopes to "
        rf"$a_n=\frac{{2a_1}}{{n(n+1)}}$, so $a_{{{n}}}={inner(ans)}$.",
        [Fraction(c, n * (n + 1)), Fraction(c, n * n), Fraction(2 * c, n * (n - 1)), Fraction(c, n),
         Fraction(2 * c, (n + 1) * (n + 2)), Fraction(2 * c, n + 1), Fraction(4 * c, n * (n + 1))])


@checks("sequence-29")
def _(p):
    c, n = p
    total, a = Fraction(c), Fraction(c)
    for m in range(2, n + 1):
        a = total / (m * m - 1)  # total + a = m^2 a
        total += a
    return a


@idea("invariant-30", 2, "invariants", [20, 30, 50, 99, 100, 2027],
      "Try adding one to every number.")
def reciprocal_board(n):
    return out(
        rf"The numbers $1,\frac12,\frac13,\ldots,\frac1{{{n}}}$ are written on a board. Repeatedly, two numbers "
        rf"$a,b$ are replaced by $a+b+ab$, until one remains. What is it?",
        n,
        rf"$1+(a+b+ab)=(1+a)(1+b)$, so the product of (number $+1$) never changes. At the start it is "
        rf"$\prod_{{k=1}}^{{{n}}}\frac{{k+1}}{{k}}={n + 1}$, so the last number is ${n}$.",
        [n + 1, n - 1, 1, 2 * n, n * (n + 1) // 2, n + 2])


@checks("invariant-30")
def _(n):
    import random
    xs = [Fraction(1, k) for k in range(1, n + 1)]
    r = random.Random(n)
    r.shuffle(xs)
    while len(xs) > 1:
        a = xs.pop()
        i = r.randrange(len(xs))
        xs[i] = a + xs[i] + a * xs[i]
    return xs[0]


@idea("invariant-31", 2, "invariants", [(3, 5, 8), (4, 6, 10), (5, 7, 13), (6, 11, 14), (7, 9, 13),
                                        (2, 8, 15)],
      "Track the differences between the colour counts, modulo three.")
def lamps(p):
    r, g, b = p
    pairs = [(x, y) for x, y in itertools.combinations(p, 2) if (x - y) % 3 == 0]
    ans = min(max(x, y) for x, y in pairs)
    x, y = sorted(min(pairs, key=max))
    z = r + g + b - x - y
    return out(
        rf"There are ${r}$ red, ${g}$ green and ${b}$ blue lamps. In one move you pick two lamps of different "
        rf"colours and switch both to the third colour. What is the fewest moves that makes all the lamps one "
        rf"colour?",
        ans,
        rf"Each move changes the difference of any two counts by $0$ or $\pm3$, so only two colours whose counts "
        rf"agree mod $3$ can both vanish: here those with ${x}$ and ${y}$ lamps. A move lowers the larger count by "
        rf"at most $1$, so at least ${y}$ moves are needed. And ${y}$ suffice: pair the two colours off ${x}$ "
        rf"times. The ${y - x}$ left over (a multiple of $3$) go three at a time: pair one with a lamp of the "
        rf"third colour, then two with the two lamps this creates.",
        [ans - 1, ans + 1, (x + y) // 2, x + y, ans + 2, x, ans + 3])


@checks("invariant-31")
def _(p):
    frontier, seen, moves = [p], {p}, 0
    total = sum(p)
    while frontier:
        if any(total in s for s in frontier):
            return moves
        nxt = []
        for s in frontier:
            for i, j in itertools.combinations(range(3), 2):
                if s[i] and s[j]:
                    t = list(s)
                    t[i] -= 1
                    t[j] -= 1
                    t[3 - i - j] += 2
                    t = tuple(t)
                    if t not in seen:
                        seen.add(t)
                        nxt.append(t)
        frontier, moves = nxt, moves + 1
    raise AssertionError("unreachable")


@idea("number-32", 2, "number", [6, 12, 20, 30, 36, 60],
      "Clear the fractions and add a suitable constant to both sides so that it factorises.")
def unit_fractions(n):
    ans = len(divisor_list(n * n))
    return out(
        rf"How many ordered pairs $(x,y)$ of positive integers satisfy $\dfrac1x+\dfrac1y=\dfrac1{{{n}}}$?",
        ans,
        rf"Rearranging, $(x-{n})(y-{n})={n * n}$, and both brackets must be positive (two negative brackets "
        rf"would give a product below ${n * n}$). So pairs correspond to divisors of ${n * n}$, of which there "
        rf"are ${ans}$.",
        [(ans + 1) // 2, len(divisor_list(n)), ans - 1, 2 * ans, ans + 1, 2 * len(divisor_list(n))])


@checks("number-32")
def _(n):
    count = 0
    for x in range(n + 1, n * n + n + 1):
        if (n * x) % (x - n) == 0:
            count += 1
    return count


@idea("geometry-33", 2, "geometry", [(2, 13), (3, 15), (4, 25), (5, 29), (6, 39), (6, 30)],
      "The two tangents from a vertex to the incircle are equal.")
def incircle_area(p):
    r, c = p
    ans = r * (c + r)
    return out(
        rf"A right-angled triangle has hypotenuse ${c}$ and its inscribed circle has radius ${r}$. "
        rf"What is the area of the triangle?",
        ans,
        rf"Equal tangents give $c=(a-r)+(b-r)$, so $a+b={c}+{2 * r}$ and the semiperimeter is ${c + r}$. Area "
        rf"$=rs={r}\times{c + r}={ans}$.",
        [r * c, ans // 2, 2 * ans, r * (c + 2 * r), r * (2 * c + r), ans + r * r, ans - r * r])


@checks("geometry-33")
def _(p):
    r, c = p

    def inradius(t):
        pts = ((0.0, 0.0), (c * math.cos(t), 0.0), (0.0, c * math.sin(t)))
        per = sum(math.dist(pts[i], pts[i - 1]) for i in range(3))
        return 2 * shoelace(*pts) / per, shoelace(*pts)
    assert inradius(math.pi / 4)[0] >= r
    t = bisect(lambda u: inradius(u)[0] - r, 1e-9, math.pi / 4)
    return round(inradius(t)[1], 6)


# =====================================================================  level 3

@idea("number-34", 3, "number", [24, 42, 45, 48, 60, 72, 80],
      "Complete the square in $n$, then factorise a difference of two squares.")
def square_quadratic(c):
    sols = []
    seen = []
    for d in divisor_list(c * c):
        e = c * c // d
        if d < e and (e - d) % 4 == 0 and (d + e - 2 * c) % 4 == 0 and d + e > 2 * c:
            sols.append((d + e - 2 * c) // 4)
            seen.append((d, e))
    sols.sort()
    ans = sum(sols)
    return out(
        rf"Find the sum of all positive integers $n$ for which $n(n+{c})$ is a perfect square.",
        ans,
        rf"If $n(n+{c})=m^2$ then $(2n+{c}-2m)(2n+{c}+2m)={c * c}$. Writing the factors as $d<e$ gives "
        rf"$n=(d+e-{2 * c})/4$; we need this to be a positive integer and $e-d$ divisible by $4$. The "
        rf"values are $n={', '.join(map(str, sols))}$, with sum ${ans}$.")


@checks("number-34")
def _(c):
    # n^2 < n(n+c) < (n + c/2)^2 bounds m - n, which forces n < c^2
    return sum(n for n in range(1, c * c) if math.isqrt(n * (n + c)) ** 2 == n * (n + c))


@idea("number-35", 3, "number", [100, 200, 300, 500, 700, 1000],
      "Which values of $n+1$ cause trouble?")
def triangle_divides(n):
    odd = [q for q in range(3, n + 2, 2) if all(q % d for d in range(3, math.isqrt(q) + 1, 2))]
    ans = n - len(odd)
    return out(
        rf"For how many positive integers $n\le {n}$ does $1+2+\cdots+n$ divide $n!$ exactly?",
        ans,
        rf"$n!\big/\tfrac{{n(n+1)}}2=\frac{{2\,(n-1)!}}{{n+1}}$. This fails when $n+1$ is an odd prime. If $n+1$ "
        rf"is composite (or $2$) it succeeds, its factors appearing in $2\,(n-1)!$. There are ${len(odd)}$ odd "
        rf"primes up to ${n + 1}$, leaving ${n}-{len(odd)}={ans}$.")


@checks("number-35")
def _(n):
    f, count = 1, 0
    for m in range(1, n + 1):
        f *= m
        count += f % (m * (m + 1) // 2) == 0
    return count


@idea("digits-36", 3, "digits", [101, 111, 216, 313, 418, 505],
      "What do $n$ and its digit sum have in common modulo nine? How big can the digit sum be?")
def self_numbers(t):
    sols = [n for n in range(max(1, t - 27), t) if n + digit_sum(n) == t]
    ans = sum(sols)
    shown = ", ".join(rf"{n}+{digit_sum(n)}" for n in sols)
    return out(
        rf"Let $S(n)$ be the sum of the digits of $n$. Find the sum of all positive integers $n$ with "
        rf"$n+S(n)={t}$.",
        ans,
        rf"$S(n)\le 27$, so $n\ge {t - 27}$. Also $n\equiv S(n)\pmod 9$, so $2n\equiv {t}$, giving "
        rf"$n\equiv {t * 5 % 9}\pmod 9$. Checking those few values: ${t}={'='.join(shown.split(', '))}$. "
        rf"The sum is ${ans}$.")


@checks("digits-36")
def _(t):
    return sum(n for n in range(1, t) if n + sum(int(ch) for ch in str(n)) == t)


@idea("digits-37", 3, "digits", [20, 30, 45, 60, 75, 100],
      "Each term is one less than a power of ten.")
def nines_sum(n):
    value = (10 ** (n + 1) - 10) // 9 - n
    ans = digit_sum(value)
    return out(
        rf"Let $N=9+99+999+\cdots+99\ldots9$, where the last term has ${n}$ nines. What is the sum of the "
        rf"digits of $N$?",
        ans,
        rf"$N=(10+10^2+\cdots+10^{{{n}}})-{n}=11\ldots10-{n}$, where the first number has ${n}$ ones then a zero. "
        rf"Subtracting ${n}$ only affects the last few digits: they become ${str(value)[-4:]}$, preceded by "
        rf"${n - 3}$ ones. The digit sum is ${ans}$.")


@checks("digits-37")
def _(n):
    return digit_sum(sum(int("9" * k) for k in range(1, n + 1)))


@idea("counting-38", 3, "combinatorics", [8, 9, 10, 11, 12],
      "Numbers of different parity can never differ by two.")
def no_difference_two(n):
    fib = [0, 1]
    while len(fib) < 12:
        fib.append(fib[-1] + fib[-2])
    a, b = (n + 1) // 2, n // 2
    ans = fib[a + 2] * fib[b + 2]
    return out(
        rf"How many subsets of $\{{1,2,\ldots,{n}\}}$, including the empty set, contain no two elements that "
        rf"differ by exactly $2$?",
        ans,
        rf"The odd and even numbers are independent chains, of lengths ${a}$ and ${b}$, and in each we may not "
        rf"take neighbours. A chain of length $k$ has $F_{{k+2}}$ such subsets (Fibonacci), so the total is "
        rf"${fib[a + 2]}\times{fib[b + 2]}={ans}$.")


@checks("counting-38")
def _(n):
    return sum(mask & (mask >> 2) == 0 for mask in range(1 << n))


@idea("counting-39", 3, "combinatorics", [("cube", 4), ("cube", 6), ("tetrahedron", 5), ("tetrahedron", 6),
                                          ("tetrahedron", 7), ("octahedron", 4), ("octahedron", 5)],
      "By symmetry you only need to track how far the ant is from home.")
def ant_walks(p):
    solid, n = p
    if solid == "cube":
        ans = (3 ** n + 3) // 4
        why = (rf"Count walks by the parity of moves in each of the three directions. The number with all three "
               rf"even is $\frac18\sum_{{\pm}}(\pm1\pm1\pm1)^{{{n}}}=\frac{{2\cdot 3^{{{n}}}+6}}{{8}}={ans}$.")
    elif solid == "tetrahedron":
        ans = (3 ** n + 3 * (-1) ** n) // 4
        why = (rf"Let $h_n$ count walks ending at the start. Of the $3^{{n-1}}$ walks of length $n-1$, those not "
               rf"at the start have one step home, so $h_n=3^{{n-1}}-h_{{n-1}}$ with $h_1=0$. This gives "
               rf"$h_{{{n}}}={ans}$.")
    else:
        ans = (4 ** n + 2 * (-2) ** n) // 6
        h = [1, 0]
        for m in range(2, n + 1):
            h.append(2 * h[-1] + 8 * h[-2])
        why = (rf"Group vertices as start, the four neighbours and the opposite one. With $h_n,e_n,o_n$ walks to "
               rf"the start, to all neighbours and to the opposite vertex: $h_n=e_{{n-1}}$, $o_n=e_{{n-1}}=h_n$ "
               rf"and $e_n=4h_{{n-1}}+2e_{{n-1}}+4o_{{n-1}}$. So $h_{{n+1}}=2h_n+8h_{{n-1}}$, giving "
               rf"$h_{{{n}}}={ans}$.")
    return out(
        rf"An ant walks along the edges of a regular {solid}, going from one vertex to an adjacent vertex at each "
        rf"step. How many walks of exactly ${n}$ steps start and finish at the same given vertex?",
        ans, why)


@checks("counting-39")
def _(p):
    solid, n = p
    if solid == "cube":
        verts = list(itertools.product((0, 1), repeat=3))
        edge = lambda u, v: sum(a != b for a, b in zip(u, v)) == 1
    elif solid == "tetrahedron":
        verts = [(1, 1, 1), (1, -1, -1), (-1, 1, -1), (-1, -1, 1)]
        edge = lambda u, v: math.dist(u, v) > 0
    else:
        verts = [tuple(s if i == j else 0 for j in range(3)) for i in range(3) for s in (1, -1)]
        edge = lambda u, v: math.isclose(math.dist(u, v), math.sqrt(2))
    ways = {verts[0]: 1}
    for _ in range(n):
        ways = {v: sum(c for u, c in ways.items() if edge(u, v)) for v in verts}
    return ways[verts[0]]


@idea("geometry-40", 3, "geometry", [(19, 22), (22, 31), (13, 19), (26, 23), (29, 22), (31, 38)],
      "Let the medians meet at the centroid and use Pythagoras three times.")
def perpendicular_medians(p):
    a, b = p
    ans = (a * a + b * b) // 5
    return out(
        rf"In triangle $ABC$, $BC={a}$ and $CA={b}$. The medians drawn from $A$ and from $B$ meet at right "
        rf"angles. What is $AB^2$?",
        ans,
        rf"Let $G$ be the centroid, $GA=2x$, $GB=2y$, so the other parts of the medians are $x,y$. Right angles "
        rf"at $G$ give $AB^2=4x^2+4y^2$, $(a/2)^2=4y^2+x^2$ and $(b/2)^2=4x^2+y^2$. Adding the last two, "
        rf"$a^2+b^2=20(x^2+y^2)=5AB^2$. So $AB^2=\frac{{{a * a}+{b * b}}}5={ans}$.")


@checks("geometry-40")
def _(p):
    a, b = p

    def build(t):
        C, B, A = (0.0, 0.0), (float(a), 0.0), (b * math.cos(t), b * math.sin(t))
        ma = ((B[0] + C[0]) / 2 - A[0], (B[1] + C[1]) / 2 - A[1])
        mb = ((A[0] + C[0]) / 2 - B[0], (A[1] + C[1]) / 2 - B[1])
        return ma[0] * mb[0] + ma[1] * mb[1], math.dist(A, B) ** 2
    lo, hi = 1e-6, math.pi - 1e-6
    assert (build(lo)[0] > 0) != (build(hi)[0] > 0)
    return round(build(bisect(lambda t: build(t)[0], lo, hi))[1], 6)


@idea("geometry-41", 3, "geometry", [(4, 9), (9, 16), (25, 49), (16, 81), (36, 121), (49, 144), (64, 225)],
      "Compare triangles that share a height: areas are in the ratio of the bases.")
def trapezium(p):
    a, b = p
    m = math.isqrt(a * b)
    ans = a + b + 2 * m
    return out(
        rf"The diagonals of a trapezium $ABCD$, with $AB$ parallel to $DC$, cross at $E$. Triangle $ABE$ has "
        rf"area ${b}$ and triangle $CDE$ has area ${a}$. What is the area of the trapezium?",
        ans,
        rf"$ABE$ and $CDE$ are similar with side ratio $\sqrt{{{b}}}:\sqrt{{{a}}}$, so $BE:ED={math.isqrt(b)}:"
        rf"{math.isqrt(a)}$. Then each side triangle, such as $ADE$, has area ${b}\times\frac{{{math.isqrt(a)}}}"
        rf"{{{math.isqrt(b)}}}={m}$. Total ${a}+{b}+2\times{m}={ans}$.")


@checks("geometry-41")
def _(p):
    a, b = p
    u = 10.0  # length of AB; DC, the height and a skew are then free or forced

    def build(v, h, skew):
        A, B, C, D = (0.0, 0.0), (u, 0.0), (skew + v, h), (skew, h)
        # E = A + s (C - A) = B + t (D - B)
        s, _ = solve2((C[0], -(D[0] - B[0])), (C[1], -(D[1] - B[1])), (u, 0.0))
        E = (s * C[0], s * C[1])
        return A, B, C, D, E

    def solve2(r1, r2, rhs):
        det = r1[0] * r2[1] - r1[1] * r2[0]
        return ((rhs[0] * r2[1] - r1[1] * rhs[1]) / det, (r1[0] * rhs[1] - rhs[0] * r2[0]) / det)

    results = []
    for skew in (1.0, 4.0):
        def equations(z):
            A, B, C, D, E = build(z[0], z[1], skew)
            return [shoelace(A, B, E) - b, shoelace(C, D, E) - a]
        v, h = newton(equations, [u * math.sqrt(a / b) * 1.2, 2 * b / u * 1.5])
        A, B, C, D, _ = build(v, h, skew)
        results.append(shoelace(A, B, C, D))
    assert math.isclose(*results, rel_tol=1e-7)
    return round(results[0], 6)


@idea("geometry-42", 3, "geometry", [(11, 13, 17), (7, 9, 19), (14, 8, 23), (9, 17, 24), (5, 10, 25),
                                     (12, 15, 21)],
      "Drop perpendiculars from the point to all four sides.")
def flag(p):
    a, b, c = p
    ans = a * a + c * c - b * b
    return out(
        rf"A point $P$ lies inside a rectangle $ABCD$ with $PA={a}$, $PB={b}$ and $PC={c}$. "
        rf"What is $PD^2$?",
        ans,
        rf"Let $P$ be at distances $p,q$ from two opposite sides and $r,s$ from the other two. Then "
        rf"$PA^2+PC^2=(p^2+r^2)+(q^2+s^2)=PB^2+PD^2$. So $PD^2={a * a}+{c * c}-{b * b}={ans}$.")


@checks("geometry-42")
def _(p):
    a, b, c = p
    found = []
    for i in range(1, 400):
        w = i * (a + b) / 400
        x = (a * a - b * b + w * w) / (2 * w)
        if not (0 < x < w and a * a - x * x > 0):
            continue
        y = math.sqrt(a * a - x * x)
        rest = c * c - (w - x) ** 2
        if rest <= 0:
            continue
        h = y + math.sqrt(rest)
        assert math.isclose(math.dist((x, y), (w, h)), c) and math.isclose(math.dist((x, y), (w, 0)), b)
        found.append(math.dist((x, y), (0, h)) ** 2)
    assert found and max(found) - min(found) < 1e-6
    return round(found[0], 6)


# (x^2 - a x + b) ^ (x^2 - c x + d) = 1
EXPONENTS = [(5, 5, 9, 20), (7, 11, 13, 42), (5, 5, 11, 30), (9, 19, 5, 6), (7, 11, 9, 18), (3, 1, 9, 14)]


@idea("algebra-43", 3, "algebra", EXPONENTS,
      "There are three different ways for a power to equal one.")
def power_one(p):
    a, b, c, d = p
    base = lambda x: x * x - a * x + b
    expo = lambda x: x * x - c * x + d
    one = [x for x in range(-60, 60) if base(x) == 1]
    zero = [x for x in range(-60, 60) if expo(x) == 0 and base(x) != 0]
    minus = [x for x in range(-60, 60) if base(x) == -1]
    good = [x for x in minus if expo(x) % 2 == 0]
    sols = sorted(set(one + zero + good))
    ans = sum(x * x for x in sols)
    fmt = lambda xs: ",".join(map(str, sorted(xs))) if xs else r"\text{none}"
    return out(
        rf"Find the sum of the squares of all the distinct real numbers $x$ satisfying "
        rf"$\left(x^2-{a}x+{b}\right)^{{x^2-{c}x+{d}}}=1$.",
        ans,
        rf"Either the base is $1$ ($x={fmt(one)}$), or the exponent is $0$ with non-zero base ($x={fmt(zero)}$), "
        rf"or the base is $-1$ (at $x={fmt(minus)}$) with an even exponent, which holds for $x={fmt(good)}$. "
        rf"The distinct solutions are ${fmt(sols)}$, and their squares sum to ${ans}$.")


@checks("algebra-43")
def _(p):
    a, b, c, d = p
    base = lambda x: x * x - a * x + b
    expo = lambda x: x * x - c * x + d
    roots = []

    def scan(f):
        grid = [-30 + i / 997 for i in range(60 * 997 + 1)]
        for lo, hi in zip(grid, grid[1:]):
            if (f(lo) > 0) != (f(hi) > 0):
                roots.append(bisect(f, lo, hi, 80))

    # positive base: exponent * ln(base) = 0, i.e. one of the two factors changes sign
    scan(lambda x: base(x) - 1)
    scan(lambda x: expo(x) if base(x) > 0 else 1.0)
    # non-positive base: a real power needs an integer exponent, and |base| = 1
    scan(lambda x: base(x) + 1)
    scan(lambda x: expo(x) if base(x) < 0 else 1.0)
    keep = []
    for x in roots:
        v, e = base(x), expo(x)
        if abs(e - round(e)) < 1e-7:
            e = float(round(e))
        if v > 0 or e == int(e):
            if abs(v) > 1e-9 and math.isclose(v ** e, 1, abs_tol=1e-6) and all(abs(x - y) > 1e-6 for y in keep):
                keep.append(x)
    return round(sum(x * x for x in keep), 6)


@idea("algebra-44", 3, "algebra", [(2, 6), (2, 7), (2, 8), (3, 4), (3, 5), (4, 4)],
      "Write the polynomial in the basis of binomial coefficients $\\binom{x}{j}$.")
def binomial_polynomial(p):
    r, n = p
    full = r ** (n + 1)
    ans = full - (r - 1) ** (n + 1)
    lead = r"\binom{x}{j}" if r == 2 else rf"{r - 1}^j\binom{{x}}{{j}}"
    return out(
        rf"A polynomial $P$ of degree at most ${n}$ satisfies $P(k)={r}^k$ for $k=0,1,\ldots,{n}$. "
        rf"What is $P({n + 1})$?",
        ans,
        rf"$P(x)=\sum_{{j=0}}^{{{n}}}{lead}$ has degree ${n}$ and agrees with ${r}^k=(1+{r - 1})^k$ at each "
        rf"$k\le{n}$, by the binomial theorem. At $x={n + 1}$ only the last term of the expansion is missing, so "
        rf"$P({n + 1})={r}^{{{n + 1}}}-{r - 1}^{{{n + 1}}}={ans}$.")


@checks("algebra-44")
def _(p):
    r, n = p
    x = n + 1
    total = Fraction(0)
    for i in range(n + 1):
        term = Fraction(r ** i)
        for j in range(n + 1):
            if j != i:
                term *= Fraction(x - j, i - j)
        total += term
    return int(total) if total.denominator == 1 else total


@idea("inequality-45", 3, "inequalities", [15, 16, 17, 18, 19, 20],
      "Start from $2+3+4+\\cdots$ and decide what to do with what is left over.")
def distinct_product(n):
    parts, k = [], 2
    while sum(parts) + k <= n:
        parts.append(k)
        k += 1
    left = n - sum(parts)
    for i in range(left):
        parts[len(parts) - 1 - i % len(parts)] += 1
    ans = math.prod(parts)
    return out(
        rf"Distinct positive integers add up to ${n}$. What is the largest possible value of their product?",
        ans,
        rf"Using $1$ wastes sum, and a gap of two or more between parts, or two separate gaps, can be closed up "
        rf"to raise the product. So take consecutive integers from $2$ (or $3$) with at most one gap, using as "
        rf"many terms as possible. Here that is ${'+'.join(map(str, sorted(parts)))}={n}$, with product ${ans}$.")


@checks("inequality-45")
def _(n):
    @lru_cache(maxsize=None)
    def best(total, smallest):
        if total == 0:
            return 1
        return max((k * best(total - k, k + 1) for k in range(smallest, total + 1)), default=0)
    return best(n, 1)


@idea("inequality-46", 3, "inequalities", [4, 5, 6, 7, 8],
      "Count by how many of the three coordinates are non-zero.")
def octahedron_points(n):
    terms = [1, 6 * n, 12 * math.comb(n, 2), 8 * math.comb(n, 3)]
    ans = sum(terms)
    return out(
        rf"How many triples $(x,y,z)$ of integers, which may be negative or zero, satisfy "
        rf"$|x|+|y|+|z|\le {n}$?",
        ans,
        rf"If $k$ coordinates are non-zero, choose which ($\binom3k$), their signs ($2^k$) and positive sizes with "
        rf"sum at most ${n}$ ($\binom{{{n}}}{{k}}$). The total is ${'+'.join(map(str, terms))}={ans}$.")


@checks("inequality-46")
def _(n):
    span = range(-n, n + 1)
    return sum(abs(x) + abs(y) + abs(z) <= n for x in span for y in span for z in span)


@idea("function-47", 3, "functions", [300, 500, 700, 750, 900, 1000],
      "Compute small values and look at what happens just after each power of two.")
def josephus_like(n):
    m = n.bit_length() - 1
    ans = 2 * (n - 2 ** m) + 1
    return out(
        rf"A function $f$ on the positive integers satisfies $f(1)=1$, $f(2n)=2f(n)-1$ and $f(2n+1)=2f(n)+1$. "
        rf"What is $f({n})$?",
        ans,
        rf"Induction shows $f(2^m+t)=2t+1$ for $0\le t<2^m$: both rules preserve this form. Since "
        rf"${n}=2^{{{m}}}+{n - 2 ** m}$, we get $f({n})=2\times{n - 2 ** m}+1={ans}$.")


@checks("function-47")
def _(p):
    @lru_cache(maxsize=None)
    def f(n):
        if n == 1:
            return 1
        return 2 * f(n // 2) + (1 if n % 2 else -1)
    return f(p)


@idea("logic-48", 3, "logic", [51, 75, 100, 137, 200, 301],
      "Where in the queue can the truth-tellers be?")
def queue(n):
    ans = n // 2
    return out(
        rf"${n}$ people stand in a queue, each a knight (always truthful) or a knave (always lying). Each says: "
        rf"'There are more knaves behind me than knights in front of me.' How many knights are there?",
        ans,
        rf"Going back one place, 'knaves behind' never increases and 'knights in front' never decreases, so the "
        rf"true statements come first: the knights are the front $k$ people. The last knight needs "
        rf"${n}-k>k-1$; the first knave needs ${n}-k-1\le k$. So ${n}-1\le 2k<{n}+1$, giving $k={ans}$.")


@checks("logic-48")
def _(n):
    answers = set()
    for knaves in range(n + 1):
        states = {0}  # possible numbers of knights so far
        for i in range(n):
            nxt = set()
            for k in states:
                liars_ahead = i - k
                for knight in (1, 0):
                    behind = knaves - liars_ahead - (1 - knight)
                    if 0 <= behind <= n - i - 1 and (behind > k) == bool(knight):
                        nxt.add(k + knight)
            states = nxt
        if n - knaves in states:
            answers.add(n - knaves)
    assert len(answers) == 1
    return answers.pop()


@idea("counting-49", 3, "combinatorics", [(100, 3), (100, 7), (200, 5), (300, 9), (500, 7), (250, 11)],
      "Sort the integers by their remainders. Which remainders clash?")
def no_multiple_sum(p):
    n, d = p
    size = [sum(1 for i in range(1, n + 1) if i % d == r) for r in range(d)]
    picks = [max(size[r], size[d - r]) for r in range(1, (d + 1) // 2)]
    ans = sum(picks) + 1
    return out(
        rf"What is the largest number of integers that can be chosen from $1,2,\ldots,{n}$ so that no two of the "
        rf"chosen integers have a sum divisible by ${d}$?",
        ans,
        rf"Remainders $r$ and ${d}-r$ clash, so from each such pair of classes take only the larger one; at most "
        rf"one multiple of ${d}$ can be used. The class sizes chosen are ${'+'.join(map(str, picks))}$, plus $1$, "
        rf"giving ${ans}$.")


@checks("counting-49")
def _(p):
    n, d = p
    nbrs = {x: frozenset(y for y in range(1, n + 1) if y != x and (x + y) % d == 0) for x in range(1, n + 1)}
    # merge interchangeable vertices: same open neighbourhood (independent twins) add their weight,
    # same closed neighbourhood (a clique) counts once
    groups = {}
    cliques = {}
    for x, ns in nbrs.items():
        cliques.setdefault(ns | {x}, []).append(x)
    keep = [v[0] for v in cliques.values()]
    for x in keep:
        groups.setdefault(frozenset(y for y in nbrs[x] if y in keep), []).append(x)
    nodes = list(groups.values())
    best = 0
    for mask in range(1 << len(nodes)):
        chosen = [nodes[i] for i in range(len(nodes)) if mask >> i & 1]
        if all(b[0] not in nbrs[a[0]] for a, b in itertools.combinations(chosen, 2)):
            picked = [x for g in chosen for x in g]
            assert all((x + y) % d for x, y in itertools.combinations(picked[:60], 2))
            best = max(best, len(picked))
    return best


PATTERNS = ["HHH", "HTHT", "HTHTH", "HHTHH", "HHHHH", "THTTHT", "HHHHHHH", "HTHTHTH"]


@idea("probability-50", 3, "probability", PATTERNS,
      "Imagine a fair casino: which gamblers are still in the money when the pattern first appears?")
def pattern_wait(w):
    overlaps = [k for k in range(1, len(w) + 1) if w[:k] == w[-k:]]
    ans = sum(2 ** k for k in overlaps)
    return out(
        rf"A fair coin is tossed until the consecutive results {w} appear (H for heads, T for tails). What is the "
        rf"expected number of tosses?",
        ans,
        rf"A new gambler joins before each toss, stakes $1$ on {w} in order, doubling each time. The casino is "
        rf"fair, so the expected takings equal the expected payout. At the end, the winners are those matching "
        rf"the overlaps of {w} with itself, of lengths ${', '.join(map(str, overlaps))}$, so the payout is "
        rf"${'+'.join(f'2^{{{k}}}' for k in overlaps)}={ans}$.")


@checks("probability-50")
def _(w):
    n = len(w)

    def step(s, ch):
        t = w[:s] + ch
        return next(k for k in range(len(t), -1, -1) if t.endswith(w[:k]))
    matrix, rhs = [], []
    for s in range(n):
        row = [Fraction(int(i == s)) for i in range(n)]
        for ch in "HT":
            t = step(s, ch)
            if t < n:
                row[t] -= Fraction(1, 2)
        matrix.append(row)
        rhs.append(1)
    value = solve_linear(matrix, rhs)[0]
    return int(value) if value.denominator == 1 else value


@idea("probability-51", 3, "probability", [10, 15, 20, 25, 30, 40],
      "An arithmetic progression is fixed by its two end terms. What must be true of them?")
def ap_probability(n):
    good = math.comb((n + 1) // 2, 2) + math.comb(n // 2, 2)
    total = math.comb(n, 3)
    f = Fraction(good, total)
    return out(
        rf"Three different integers are chosen at random from $1,2,\ldots,{n}$. The probability that, in some "
        rf"order, they form an arithmetic progression is $\dfrac pq$ in lowest terms. Find $p+q$.",
        f.numerator + f.denominator,
        rf"The smallest and largest must have the same parity, and then the middle term is forced. So there are "
        rf"$\binom{{{(n + 1) // 2}}}2+\binom{{{n // 2}}}2={good}$ good sets out of $\binom{{{n}}}3={total}$. "
        rf"The probability is {tex(f)}, so $p+q={f.numerator + f.denominator}$.")


@checks("probability-51")
def _(n):
    sets = list(itertools.combinations(range(1, n + 1), 3))
    f = Fraction(sum(a + c == 2 * b for a, b, c in sets), len(sets))
    return f.numerator + f.denominator


@idea("sequence-52", 3, "sequences", [20, 30, 50, 70, 90, 100],
      "Write down the first dozen terms, subtract one from each, and think in base three.")
def no_three_in_line(k):
    ans = int(format(k - 1, "b"), 3) + 1
    return out(
        rf"A sequence starts $1,2$. Each later term is the smallest integer larger than the previous term such "
        rf"that no three terms (not necessarily consecutive) form an arithmetic progression. What is term "
        rf"number ${k}$?",
        ans,
        rf"Subtracting $1$ from each term gives $0,1,3,4,9,10,12,13,\ldots$: the integers whose base-$3$ digits "
        rf"are only $0$ and $1$. The $k$th of these reads $k-1$ in binary as if it were base $3$. Here "
        rf"${k - 1}={format(k - 1, 'b')}_2$, and ${format(k - 1, 'b')}_3={ans - 1}$, so the term is ${ans}$.")


@checks("sequence-52")
def _(k):
    terms, seen = [], set()
    n = 0
    while len(terms) < k:
        n += 1
        if not any((2 * b - n) in seen for b in terms):
            terms.append(n)
            seen.add(n)
    return terms[-1]


@idea("invariant-53", 3, "invariants", [9, 10, 11, 12, 13, 14],
      "Try a very small pile in two different ways. Then think about pairs or triples of stones.")
def pile_split(n):
    ans = (n ** 3 - n) // 3
    return out(
        rf"A pile of ${n}$ stones is split into two piles, then any pile with more than one stone is split again, "
        rf"until all piles are single stones. Splitting into piles of $a$ and $b$ scores $ab(a+b)$. What is the "
        rf"largest possible total score?",
        ans,
        rf"Since $(a+b)^3-a^3-b^3=3ab(a+b)$, each split scores a third of the drop in the sum of cubes of pile "
        rf"sizes. So every way of splitting gives the same total, $\frac{{{n}^3-{n}}}{{3}}={ans}$.")


@checks("invariant-53")
def _(n):
    @lru_cache(maxsize=None)
    def totals(m):
        if m == 1:
            return frozenset({0})
        return frozenset(a * (m - a) * m + x + y for a in range(1, m) for x in totals(a) for y in totals(m - a))
    return max(totals(n))
