"""Code: two short Python puzzles a day, of different kinds.

The kinds follow a six-day cycle (each appears three times in it) and each
kind walks its own shuffled list, so with at least 13 puzzles of a kind nothing
comes back within 25 days. The bank and its proofs are in code_bank.py.
"""
import contextlib
import datetime as dt
import io
import re

from . import code_bank as bank
from .rng import rng_for

EPOCH = dt.date(2027, 1, 1)
CYCLE = [("output", "bug"), ("blank", "cost"), ("output", "blank"),
         ("bug", "cost"), ("output", "cost"), ("bug", "blank")]
MAX_LINES, MAX_WIDTH = 14, 44
PUBLIC = ("id", "kind", "title", "prompt", "code", "options", "answer", "explain")


def entries(kind: str) -> list:
    """The bank for one kind, in the fixed order it is served."""
    out = list(bank.BANK[kind])
    rng_for("code", f"order-{kind}").shuffle(out)
    return out


def publish(entry: dict, variant: int, position: int) -> dict:
    v = entry["variants"][variant % len(entry["variants"])]
    out = {"id": f"{entry['id']}-{variant % len(entry['variants'])}", "kind": entry["kind"],
           "title": entry["title"], "prompt": v["prompt"], "code": v["code"], "explain": v["explain"]}
    if entry["kind"] == "bug":
        out["answer"] = v["answer"]
    else:
        right, *wrong = v["options"]
        position %= 4
        out["options"] = wrong[:position] + [right] + wrong[position:]
        out["answer"] = position
    return {k: out[k] for k in PUBLIC if k in out}


def generate(date: str) -> dict:
    day = (dt.date.fromisoformat(date) - EPOCH).days
    week, slot = divmod(day, len(CYCLE))
    rounds = []
    for kind in CYCLE[slot]:
        # how many times this kind has been served before today
        seen = 3 * week + sum(kind in pair for pair in CYCLE[:slot])
        pool = entries(kind)
        lap, i = divmod(seen, len(pool))
        # the position of the right answer steps through 0..3, offset each lap
        rounds.append(publish(pool[i], lap, seen + lap + list(bank.BANK).index(kind)))
    return {"rounds": rounds}


# ------------------------------------------------------------------ checking
def _load(source: str) -> dict:
    ns: dict = {"__name__": "puzzle"}
    exec(compile(source, "<puzzle>", "exec"), ns)
    return ns


def passes(source: str, check) -> bool:
    """Does this code satisfy the check? Errors and endless loops count as no."""
    try:
        return bool(bank.traced(lambda: check(_load(source)))[0])
    except Exception:
        return False


def printed(source: str) -> str:
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        bank.traced(lambda: _load(source))
    return buf.getvalue().rstrip("\n")


def cost_matches(source: str, v: dict) -> list:
    """For a cost round, which options agree with measurement."""
    ns = _load(source)
    values = [v["count"](ns, *size) for size in v["sizes"]]
    if v["exact"]:
        return [all(bank.close(float(val), float(f(*s)), 1e-5) for val, s in zip(values, v["sizes"]))
                for f in v["forms"]]
    spread = []
    for f in v["forms"]:
        ratios = [val / f(*s) for val, s in zip(values, v["sizes"])]
        spread.append(max(ratios) / min(ratios))
    best = min(spread)
    return [s == best and s < 1.5 for s in spread]


def verify(entry: dict, variant: int) -> None:
    """Prove the stored answer of one bank entry from its private fields."""
    v, kind, name = entry["variants"][variant], entry["kind"], entry["id"]
    code = v["code"]
    if kind == "output":
        _require(printed(code) == v["options"][0], f"{name}: prints {printed(code)!r}")
    elif kind == "bug":
        lines = code.split("\n")
        _require(lines[v["answer"] - 1] != v["fix"], f"{name}: fix changes nothing")
        lines[v["answer"] - 1] = v["fix"]
        _require(passes("\n".join(lines), v["check"]), f"{name}: corrected code fails")
        _require(not passes(code, v["check"]), f"{name}: faulty code passes")
    elif kind == "blank":
        _require(code.count("____") == 1, f"{name}: one blank")
        got = [passes(code.replace("____", o), v["check"]) for o in v["options"]]
        _require(got == [True, False, False, False], f"{name}: options pass {got}")
    else:
        got = cost_matches(code, v)
        _require(got == [True, False, False, False], f"{name}: options match {got}")


def _require(cond, msg):
    if not cond:
        raise AssertionError(msg)


def validate(puzzle: dict) -> None:
    """Check the published shape, then re-prove each round's answer."""
    rounds = puzzle["rounds"]
    _require(len(rounds) == 2 and rounds[0]["kind"] != rounds[1]["kind"], "two rounds of different kinds")
    for r in rounds:
        kind = r["kind"]
        _require(kind in bank.BANK, "kind")
        keys = set(PUBLIC) - ({"options"} if kind == "bug" else set())
        _require(set(r) == keys, f"{r['id']}: fields {sorted(r)}")
        base, variant = re.fullmatch(r"(.+)-(\d+)", r["id"]).groups()
        entry = next(e for e in bank.BANK[kind] if e["id"] == base)
        v = entry["variants"][int(variant)]
        _require((r["code"], r["prompt"], r["explain"], r["title"])
                 == (v["code"], v["prompt"], v["explain"], entry["title"]), f"{base}: text differs from bank")
        lines = r["code"].split("\n")
        _require(len(lines) <= MAX_LINES and max(map(len, lines)) <= MAX_WIDTH, f"{base}: code too big")
        _require(len(r["prompt"]) < 250 and len(r["explain"]) < 600, f"{base}: text too long")
        if kind == "bug":
            _require(1 <= r["answer"] <= len(lines) and lines[r["answer"] - 1].strip(), f"{base}: line")
        else:
            o = r["options"]
            _require(len(o) == 4 == len(set(o)) and max(map(len, o)) <= 40, f"{base}: options")
            _require(0 <= r["answer"] < 4 and o[r["answer"]] == v["options"][0], f"{base}: answer")
        verify(entry, int(variant))
