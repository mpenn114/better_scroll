"""One-off: sample data/chess_puzzles.csv from the CC0 lichess puzzle database.

Streams the .zst and stops early (ids are random, so the head is a fair sample).
    python -m games_gen.sample_chess          (needs `pip install zstandard`)
"""
import csv
import io
import random
import urllib.request
from collections import Counter
from pathlib import Path

import chess
import zstandard

URL = "https://database.lichess.org/lichess_db_puzzle.csv.zst"
OUT = Path(__file__).parent / "data" / "chess_puzzles.csv"
SCAN, PER_BIN, BINS = 1_200_000, 300, 10
GENERIC = {"short", "long", "veryLong", "middlegame", "endgame", "opening", "crushing", "advantage",
           "mate", "master", "masterVsMaster", "superGM", "equality"}


def main():
    req = urllib.request.Request(URL, headers={"User-Agent": "puzzle-sampler"})
    pool = [[] for _ in range(BINS)]
    with urllib.request.urlopen(req) as resp:
        text = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(resp), encoding="utf-8")
        for i, row in enumerate(csv.DictReader(text)):
            if i >= SCAN:
                break
            rating = int(row["Rating"])
            moves = row["Moves"].split()
            if not (1200 <= rating < 2200 and int(row["Popularity"]) >= 90 and int(row["NbPlays"]) >= 1000
                    and int(row["RatingDeviation"]) <= 90 and 2 <= len(moves) - 1 <= 8):
                continue
            pool[(rating - 1200) // 100].append(
                (row["PuzzleId"], row["FEN"], row["Moves"], str(rating), row["Themes"]))
    r = random.Random(20260101)
    chosen = []
    for rows in pool:
        r.shuffle(rows)
        seen = Counter()
        picked = []
        for cap in (20, 40, 80, 10**9):  # relax the per-theme cap until the bin is full
            for row in rows:
                if len(picked) == PER_BIN:
                    break
                theme = next((t for t in row[4].split() if t not in GENERIC), "other")
                if row not in picked and seen[theme] < cap:
                    seen[theme] += 1
                    picked.append(row)
        chosen += picked
    for row in chosen:  # verify every line is legal
        board = chess.Board(row[1])
        for uci in row[2].split():
            move = chess.Move.from_uci(uci)
            assert move in board.legal_moves, row
            board.push(move)
    OUT.parent.mkdir(exist_ok=True)
    with OUT.open("w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["id", "fen", "moves", "rating", "themes"])
        w.writerows(sorted(chosen))
    print(len(chosen), "puzzles", OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
