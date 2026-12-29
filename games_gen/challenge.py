"""Challenge: three original maths problems a day, easiest first.

Level 1 and 2 are five-option questions; level 3 asks for a whole number from 0 to 999.
The ideas live in challenge_bank.py. Each level cycles through its ideas in a fixed order
in which neighbours differ in subject, so an idea returns only after every other idea of
that level (at least 15 days) has appeared, and then with different numbers.
"""
import datetime as dt
import math
from fractions import Fraction
from functools import lru_cache

from .challenge_bank import IDEAS, tex
from .rng import rng_for, seed_int

EPOCH = dt.date(2026, 1, 1)


def _order(level):
    """Ids of one level, interleaved so that cyclic neighbours never share a subject."""
    groups = {}
    for ident, spec in IDEAS.items():
        if spec["level"] == level:
            groups.setdefault(spec["subject"], []).append(ident)
    order, last = [], None
    while groups:
        subject = max((s for s in groups if s != last), key=lambda s: (len(groups[s]), s))
        order.append(groups[subject].pop(0))
        last = subject
        if not groups[subject]:
            del groups[subject]
    return order


ORDER = {level: _order(level) for level in (1, 2, 3)}


@lru_cache(maxsize=None)
def rendered(ident, i):
    spec = IDEAS[ident]
    return spec["render"](spec["params"][i])


@lru_cache(maxsize=None)
def checked(ident, i):
    """The answer recomputed from the problem statement."""
    spec = IDEAS[ident]
    return spec["check"](spec["params"][i])


def show(r, value):
    for key, text in r["shown"].items():
        if key == value or math.isclose(key, value, rel_tol=1e-9):
            return text
    return tex(value)


def _fallbacks(answer):
    """Near misses, used only when the listed errors cannot fill one side."""
    if isinstance(answer, float):
        return []
    if Fraction(answer).denominator == 1:
        step = 1
        return [v for k in range(1, 9) for v in (answer - k * step, answer + k * step) if v > 0 or answer <= 0]
    return [answer * f for f in (Fraction(1, 2), Fraction(2), Fraction(2, 3), Fraction(3, 2), Fraction(1, 3),
                                 Fraction(3), Fraction(3, 4), Fraction(4, 3), Fraction(1, 4))]


def options(r, target, rng):
    """Five (value, text) pairs in ascending order with the answer as close to `target` as is plausible."""
    answer = r["answer"]
    if r["listed"]:
        return [(v, show(r, v)) for v in r["listed"]]
    seen = {show(r, answer)}
    sides = {True: [], False: []}  # keyed by "below the answer"
    listed = {True: 0, False: 0}
    for n, v in enumerate(r["wrong"] + _fallbacks(answer)):
        positive = v > 0 or answer <= 0 or any(w < 0 for w in r["wrong"])
        text = show(r, v)
        if v == answer or not positive or text in seen:
            continue
        seen.add(text)
        sides[v < answer].append((v, text))
        if n < len(r["wrong"]):
            listed[v < answer] += 1
    feasible = [t for t in range(5) if len(sides[True]) >= t and len(sides[False]) >= 4 - t]
    used = {t: min(t, listed[True]) + min(4 - t, listed[False]) for t in feasible}
    pool = [t for t in feasible if used[t] >= 2] or feasible
    t = min(pool, key=lambda x: (min((x - target) % 5, (target - x) % 5), rng.random()))

    def pick(below, count):
        items = sides[below]
        first = items[:listed[below]]
        chosen = rng.sample(first, min(count, len(first)))
        return chosen + items[len(first):len(first) + count - len(chosen)]
    return sorted(pick(True, t) + [(answer, show(r, answer))] + pick(False, 4 - t), key=lambda o: o[0])


def question(level, date):
    day = (dt.date.fromisoformat(date) - EPOCH).days
    order = ORDER[level]
    ident = order[day % len(order)]
    spec = IDEAS[ident]
    i = (day // len(order) + seed_int("challenge", ident)) % len(spec["params"])
    r = rendered(ident, i)
    q = {"id": ident, "level": level, "prompt": r["prompt"]}
    if level == 3:
        q["answer"] = int(r["answer"])
    else:
        opts = options(r, (day + 2 * level) % 5, rng_for(f"challenge-{level}", date))
        q["options"] = [text for _, text in opts]
        q["answer"] = next(n for n, (v, _) in enumerate(opts) if v == r["answer"])
    q["hint"] = spec["hint"]
    q["solution"] = r["solution"]
    return q


def generate(date):
    return {"questions": [question(level, date) for level in (1, 2, 3)]}


def validate(puzzle):
    """Re-solve every question from its statement; raises ValueError on any fault."""
    def need(ok, why):
        if not ok:
            raise ValueError(f"challenge: {why}")

    qs = puzzle["questions"]
    need([q["level"] for q in qs] == [1, 2, 3], "expected levels 1, 2, 3")
    for q in qs:
        ident = q["id"]
        need(ident in IDEAS and IDEAS[ident]["level"] == q["level"], f"unknown id {ident}")
        matches = [i for i in range(len(IDEAS[ident]["params"])) if rendered(ident, i)["prompt"] == q["prompt"]]
        need(len(matches) == 1, f"{ident}: prompt is not in the bank")
        need(all(q[k].strip() for k in ("prompt", "hint", "solution")), f"{ident}: empty text")
        r, truth = rendered(ident, matches[0]), checked(ident, matches[0])
        need(math.isclose(truth, r["answer"], rel_tol=1e-9), f"{ident}: answer fails the check")
        a = q["answer"]
        need(type(a) is int, f"{ident}: answer must be an int")
        if q["level"] == 3:
            need("options" not in q and 0 <= a <= 999 and a == truth, f"{ident}: wrong typed answer {a}")
        else:
            opts = q.get("options", [])
            need(len(opts) == 5 and len(set(opts)) == 5, f"{ident}: need five distinct options")
            need(0 <= a < 5 and opts[a] == show(r, truth), f"{ident}: wrong option marked")
