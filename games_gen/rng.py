"""Seeding that is stable across processes and machines (never uses hash())."""
import hashlib
import random


def seed_int(game: str, date: str) -> int:
    return int.from_bytes(hashlib.sha256(f"{game}:{date}".encode()).digest()[:8], "big")


def rng_for(game: str, date: str) -> random.Random:
    return random.Random(seed_int(game, date))
