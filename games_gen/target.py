"""Target: make a three-digit number from six, using + - x / with whole positive steps.

Every puzzle needs at least five of its six numbers (four steps or more), checked by solving
over all subsets of the numbers.
"""
from itertools import combinations

from .rng import rng_for

SMALL = [n for n in range(1, 11) for _ in range(2)]
LARGE = [25, 50, 75, 100]
MINIMUM = 5  # numbers needed
WAYS = 3  # distinct final steps that reach the target, so it is not a needle in a haystack


def solve(numbers: list[int]) -> list[dict]:
    """For each subset (bitmask) of the numbers: value -> how it is made using exactly that subset."""
    table: list[dict] = [{} for _ in range(1 << len(numbers))]
    for i, n in enumerate(numbers):
        table[1 << i][n] = None
    for mask in range(1, 1 << len(numbers)):
        out = table[mask]
        left = (mask - 1) & mask
        while left:
            right = mask ^ left
            if left < right:  # each split once; operands are ordered by value below
                for x in table[left]:
                    for y in table[right]:
                        (a, ma), (b, mb) = ((x, left), (y, right)) if x >= y else ((y, right), (x, left))
                        results = [(a + b, "+"), (a * b, "×")]
                        if a > b:
                            results.append((a - b, "−"))
                        if a % b == 0:
                            results.append((a // b, "÷"))
                        for value, op in results:
                            if value not in out:
                                out[value] = (a, ma, op, b, mb)
            left = (left - 1) & mask
    return table


def steps(table: list[dict], mask: int, value: int) -> list[str]:
    how = table[mask][value]
    if how is None:
        return []
    a, ma, op, b, mb = how
    return [*steps(table, ma, a), *steps(table, mb, b), f"{a} {op} {b} = {value}"]


def candidates(table: list[dict]) -> list[tuple[int, int]]:
    """(target, subset) pairs that need exactly MINIMUM numbers and can be reached in several ways."""
    masks = sorted(range(1, len(table)), key=lambda m: (m.bit_count(), m))
    found = []
    for target in range(101, 1000):
        ways = [m for m in masks if target in table[m]]
        if ways and ways[0].bit_count() == MINIMUM and len(ways) >= WAYS:
            found.append((target, ways[0]))
    return found


def generate(date: str) -> dict:
    r = rng_for("target", date)
    while True:
        large = r.choice((1, 2, 2, 3))
        numbers = sorted(r.sample(LARGE, large), reverse=True) + sorted(r.sample(SMALL, 6 - large), reverse=True)
        table = solve(numbers)
        found = candidates(table)
        if found:
            target, mask = r.choice(found)
            return {"numbers": numbers, "target": target, "solution": steps(table, mask, target)}


def fewest(numbers: list[int], target: int) -> int | None:
    """Fewest numbers that make the target; an independent depth-first search used for checking."""
    seen: set = set()  # subsets already shown not to reach the target
    for size in range(1, len(numbers) + 1):
        for pool in {p for p in combinations(sorted(numbers), size)}:
            if _reaches(pool, target, seen):
                return size
    return None


def _reaches(pool: tuple[int, ...], target: int, seen: set) -> bool:
    """Can all of `pool` be combined into `target`?"""
    if len(pool) == 1:
        return pool[0] == target
    if pool in seen:
        return False
    seen.add(pool)
    for i in range(len(pool)):
        for j in range(i + 1, len(pool)):
            b, a = sorted((pool[i], pool[j]))
            rest = pool[:i] + pool[i + 1:j] + pool[j + 1:]
            for v in {a + b, a * b, a - b, a // b if a % b == 0 else 0}:
                if v > 0 and _reaches(tuple(sorted(rest + (v,))), target, seen):
                    return True
    return False


def validate(puzzle: dict) -> None:
    numbers, target, solution = puzzle["numbers"], puzzle["target"], puzzle["solution"]
    pool = SMALL + LARGE
    for n in numbers:
        assert n in pool, f"number {n} not available"
        pool.remove(n)
    assert len(numbers) == 6 and any(n in LARGE for n in numbers), "six numbers, at least one large"
    assert 101 <= target <= 999, "target range"
    have = list(numbers)
    value = None
    for line in solution:
        a, op, b, eq, result = line.split()
        a, b, value = int(a), int(b), int(result)
        have.remove(a)
        have.remove(b)
        assert eq == "=" and op in "+−×÷", f"bad step: {line}"
        assert op != "÷" or a % b == 0, f"inexact division: {line}"
        assert value == {"+": a + b, "−": a - b, "×": a * b, "÷": a // b}[op] and value > 0, f"wrong step: {line}"
        have.append(value)
    assert value == target, "solution misses the target"
    need = fewest(numbers, target)
    assert need is not None and need >= MINIMUM, f"solvable with {need} numbers"
