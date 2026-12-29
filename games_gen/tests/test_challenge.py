import datetime as dt
import json
import math
import re
from collections import Counter

import pytest

from games_gen import challenge
from games_gen.challenge_bank import IDEAS

INSTANCES = [(ident, i) for ident, spec in IDEAS.items() for i in range(len(spec["params"]))]
DATES = [(dt.date(2027, 1, 1) + dt.timedelta(i)).isoformat() for i in range(400)]


@pytest.fixture(scope="module")
def days():
    return [challenge.generate(d) for d in DATES]


def test_supply():
    levels = Counter(s["level"] for s in IDEAS.values())
    assert len(IDEAS) >= 45 and all(levels[level] >= 15 for level in (1, 2, 3))
    assert sum(len(s["params"]) >= 4 for s in IDEAS.values()) >= 25
    assert all(s["check"] for s in IDEAS.values())


@pytest.mark.parametrize("ident,i", INSTANCES)
def test_instance(ident, i):
    spec, r = IDEAS[ident], challenge.rendered(ident, i)
    truth = challenge.checked(ident, i)
    assert math.isclose(truth, r["answer"], rel_tol=1e-9), (truth, r["answer"])
    assert len(r["prompt"]) <= 420 and len(r["solution"]) <= 900
    for text in (r["prompt"], r["solution"], spec["hint"]):
        assert "\u2014" not in text and "UKMT" not in text
        assert text.count("$") % 2 == 0, text
        assert not re.search(r"[\x00-\x1f]", text), repr(text)  # an unescaped TeX backslash
        for maths in text.split("$")[1::2]:
            assert maths.count("{") == maths.count("}"), maths
    if spec["level"] == 3:
        assert truth == int(truth) and 0 <= truth <= 999
    else:
        for target in range(5):
            opts = challenge.options(r, target, challenge.rng_for("test", ident))
            values, texts = [v for v, _ in opts], [t for _, t in opts]
            assert len(set(texts)) == 5 and len(set(values)) == 5
            assert sum(math.isclose(v, truth, rel_tol=1e-9) for v in values) == 1
            assert values == (r["listed"] or sorted(values))


def test_prompts_unique():
    prompts = [challenge.rendered(*x)["prompt"] for x in INSTANCES]
    assert len(set(prompts)) == len(prompts)


def test_four_hundred_days_validate(days):
    for puzzle in days:
        challenge.validate(puzzle)
        json.dumps(puzzle, allow_nan=False)
    assert challenge.generate(DATES[37]) == days[37]


def test_schedule(days):
    for level in range(3):
        ids = [d["questions"][level]["id"] for d in days]
        for n, ident in enumerate(ids):
            assert ident not in ids[max(0, n - 14):n]
            assert n == 0 or IDEAS[ident]["subject"] != IDEAS[ids[n - 1]]["subject"]
        assert set(ids) == {k for k, s in IDEAS.items() if s["level"] == level + 1}


def test_answer_positions_spread(days):
    for level in (0, 1):
        count = Counter(d["questions"][level]["answer"] for d in days)
        assert set(count) == set(range(5)) and min(count.values()) >= 50, count


def test_validate_rejects_wrong_answer(days):
    for level in range(3):
        bad = json.loads(json.dumps(days[0]))
        q = bad["questions"][level]
        q["answer"] = (q["answer"] + 1) % 5 if level < 2 else q["answer"] + 1
        with pytest.raises(ValueError):
            challenge.validate(bad)
