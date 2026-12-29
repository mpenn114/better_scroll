import datetime as dt
import json
from collections import Counter

import pytest

from games_gen import code, code_bank

ALL = [(e, i) for pool in code_bank.BANK.values() for e in pool for i in range(len(e["variants"]))]
DATES = [(dt.date(2027, 1, 1) + dt.timedelta(i)).isoformat() for i in range(-40, 200)]


@pytest.mark.parametrize("entry,variant", ALL, ids=[f"{e['id']}-{i}" for e, i in ALL])
def test_answer_is_proved(entry, variant):
    code.verify(entry, variant)


@pytest.mark.parametrize("entry,variant", ALL, ids=[f"{e['id']}-{i}" for e, i in ALL])
def test_format(entry, variant):
    v = entry["variants"][variant]
    lines = v["code"].split("\n")
    assert len(lines) <= 14 and max(map(len, lines)) <= 44
    assert len(v["prompt"]) < 250 and len(v["explain"]) < 600
    assert "\u2014" not in v["prompt"] + v["explain"] + entry["title"]
    if entry["kind"] != "bug":
        assert len(set(v["options"])) == 4 and max(map(len, v["options"])) <= 40


def test_supply():
    for pool in code_bank.BANK.values():
        assert len(pool) >= 13
    ids = [e["id"] for e, _ in ALL]
    assert len(set(ids)) >= 60


def test_schedule():
    days = [code.generate(d)["rounds"] for d in DATES]
    for i, rounds in enumerate(days):
        assert rounds[0]["kind"] != rounds[1]["kind"]
        recent = {r["id"].rsplit("-", 1)[0] for old in days[max(0, i - 25):i] for r in old}
        assert not recent & {r["id"].rsplit("-", 1)[0] for r in rounds}, DATES[i]
        if i:
            assert {r["kind"] for r in rounds} != {r["kind"] for r in days[i - 1]}
    positions = Counter(r["answer"] for rounds in days for r in rounds if r["kind"] != "bug")
    assert max(positions.values()) - min(positions.values()) <= 0.15 * sum(positions.values()) / 4


def test_published_days_validate():
    for date in DATES[40:80]:
        p = code.generate(date)
        assert p == code.generate(date)
        assert json.loads(json.dumps(p)) == p
        code.validate(p)


def test_validate_rejects_wrong_answer():
    p = code.generate("2027-01-01")
    p["rounds"][0]["answer"] += 1
    with pytest.raises(AssertionError):
        code.validate(p)
