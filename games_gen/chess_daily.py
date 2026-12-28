"""Pick the day's tactic from the bundled lichess sample, rating rising through the week."""
import csv
import datetime as dt
import functools
from pathlib import Path

import chess

from .rng import rng_for

DATA = Path(__file__).parent / "data" / "chess_puzzles.csv"
EPOCH = dt.date(2024, 1, 1)  # a Monday


@functools.cache
def tiers():
    with DATA.open() as f:
        rows = sorted(csv.DictReader(f), key=lambda x: (int(x["rating"]), x["id"]))
    n = len(rows)
    out = []
    for t in range(7):
        tier = rows[t * n // 7:(t + 1) * n // 7]
        rng_for("chess", f"tier-{t}").shuffle(tier)
        out.append(tier)
    return out


def generate(date: str) -> dict:
    week, weekday = divmod((dt.date.fromisoformat(date) - EPOCH).days, 7)
    tier = tiers()[weekday]
    row = tier[week % len(tier)]
    setup, *line = row["moves"].split()
    board = chess.Board(row["fen"])
    board.push_uci(setup)
    return {"id": row["id"], "fen": board.fen(), "lastMove": setup, "moves": line,
            "rating": int(row["rating"]), "themes": row["themes"].split()}
