import datetime as dt
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

from games_gen import __main__ as cli, chess_daily, crowns, duo, lineup, posterior, trail, validate

ROOT = Path(__file__).resolve().parents[2]
DATES = [(dt.date(2027, 1, 1) + dt.timedelta(i)).isoformat() for i in range(60)]


@pytest.mark.parametrize("module,check", [
    (crowns, validate.crowns), (duo, validate.duo), (lineup, validate.lineup_puzzle),
    (trail, validate.trail), (chess_daily, validate.chess_puzzle)])
def test_sixty_days(module, check):
    for date in DATES:
        check(module.generate(date), date)


def test_duo_solvable_by_deduction():
    for date in DATES[:14]:
        p = duo.generate(date)
        edges = [(e["a"], e["b"], e["rel"]) for e in p["edges"]]
        assert duo.deduce(p["givens"], edges) == p["solution"]


def test_posterior_every_family_by_simulation():
    seen = set()
    for date in DATES:
        names = {n for n, _ in posterior.specs(date)[0]}
        if names - seen:
            validate.posterior_puzzle(posterior.generate(date), date)
            seen |= names
    assert len(seen) == len(posterior.INTERVAL) + len(posterior.PROBABILITY)


def test_posterior_rotation_and_wording():
    days = []
    for i in range(120):
        date = (dt.date(2027, 1, 1) + dt.timedelta(i)).isoformat()
        rounds, _ = posterior.specs(date)
        assert {s["type"] for _, s in rounds} == {"interval", "probability"}
        assert not any("hypothetical" in s["prompt"].lower() for _, s in rounds)
        names = {n for n, _ in rounds}
        assert len(names) == 3
        assert not any(names & old for old in days[-4:]), date
        days.append(names)


def test_lineup_bank_and_schedule():
    bank = lineup.bank()
    assert len(bank) >= 1000
    for p in bank:
        validate.lineup_puzzle(p)
    days = [lineup.generate((lineup.EPOCH + dt.timedelta(i)).isoformat()) for i in range(len(bank))]
    assert len({p["matchId"] for p in days}) == len(bank)
    assert all(a[a["side"]] != b[b["side"]] for a, b in zip(days, days[1:]))


def test_chess_no_repeats():
    ids = [chess_daily.generate((dt.date(2027, 1, 1) + dt.timedelta(i)).isoformat())["id"] for i in range(2000)]
    assert len(set(ids)) == len(ids)


def test_deterministic_across_processes(tmp_path):
    days = []
    for seed in ("1", "2"):
        out = tmp_path / f"{seed}.json"
        subprocess.run([sys.executable, "-m", "games_gen", "--out", str(out), "--date", "2027-03-06", "--days", "2"],
                       check=True, cwd=ROOT, env={**os.environ, "PYTHONHASHSEED": seed})
        days.append(json.loads(out.read_text())["days"])
    assert days[0] == days[1]
    assert [d["date"] for d in days[0]] == ["2027-03-07", "2027-03-06", "2027-03-05"]


def test_validator_rejects_tampering():
    day = cli.day("2027-02-01")
    day["lineup"] = {**day["lineup"], "players": day["lineup"]["players"][1:]}
    with pytest.raises(AssertionError):
        validate.validate({"version": 1, "days": [day]})
