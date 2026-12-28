"""Team Sheet: pick the day's match from the committed bank (see build_lineups.py)."""
import datetime as dt
import functools
import gzip
import json
from pathlib import Path

from .rng import rng_for

BANK = Path(__file__).parent / "data" / "lineups.json.gz"
EPOCH = dt.date(2026, 1, 1)


@functools.cache
def bank():
    return json.loads(gzip.decompress(BANK.read_bytes()))


@functools.cache
def schedule():
    """Seeded order of the whole bank, never the same guessed club on consecutive days."""
    todo = sorted(bank(), key=lambda p: p["matchId"])
    rng_for("lineup", "order").shuffle(todo)
    club = lambda p: p[p["side"]]
    out, left = [], []
    while todo:
        i = next((i for i, p in enumerate(todo) if not out or club(p) != club(out[-1])), None)
        if i is None:  # only the previous club remains
            left, todo = todo, []
        else:
            out.append(todo.pop(i))
    for p in left:  # slot the stragglers between two other clubs (the list is a cycle)
        i = next(i for i in range(len(out)) if club(p) not in (club(out[i - 1]), club(out[i])))
        out.insert(i, p)
    if club(out[0]) == club(out[-1]):
        p = out.pop()
        out.insert(next(i for i in range(1, len(out)) if club(p) not in (club(out[i - 1]), club(out[i]))), p)
    return out


def generate(date: str) -> dict:
    """One match per day; no repeats until the whole bank has been used."""
    order = schedule()
    return order[(dt.date.fromisoformat(date) - EPOCH).days % len(order)]
