"""Independently re-validate a games.json: `python -m games_gen.validate PATH`.

Uses its own solvers (different search orders from the generators) and checks the
posterior answers by forward simulation from the stated prior and likelihood.
"""
import csv
import datetime as dt
import json
import re
import sys

import chess
import numpy as np
from scipy.special import gammaln

from . import lineup, posterior
from .build_lineups import fold
from .chess_daily import DATA
from .rng import seed_int


def check(cond, msg):
    if not cond:
        raise AssertionError(msg)


def _adj(n, a, b):
    return abs(a // n - b // n) + abs(a % n - b % n) == 1


# ------------------------------------------------------------------ crowns
def crowns(p, date):
    n, reg = p["n"], p["regions"]
    wd = dt.date.fromisoformat(date).weekday()
    check(n == (7 if wd == 0 else 9 if wd > 4 else 8) and len(reg) == n * n and set(reg) == set(range(n)), "shape")
    for g in range(n):
        cells = {i for i in range(n * n) if reg[i] == g}
        seen = {min(cells)}
        while True:
            more = {c for c in cells - seen if any(_adj(n, c, s) for s in seen)}
            if not more:
                break
            seen |= more
        check(seen == cells, "region not contiguous")
    found = []

    def go(todo, placed):
        if len(found) > 1:
            return
        if not todo:
            found.append(sorted(placed))
            return
        options = {g: [c for c in range(n * n) if reg[c] == g and all(
            c // n != q // n and c % n != q % n and max(abs(c // n - q // n), abs(c % n - q % n)) > 1
            for q in placed)] for g in todo}
        g = min(options, key=lambda k: len(options[k]))
        for c in options[g]:
            go(todo - {g}, placed + [c])

    go(frozenset(range(n)), [])
    check(found == [[r * n + c for r, c in enumerate(p["solution"])]], f"crowns solutions: {len(found)}")


def _count(size, values, ok):
    """All completions (max 2) by most-constrained-cell backtracking."""
    found, g = [], [None] * size

    def go(fixed):
        if len(found) > 1:
            return
        best = None
        for i in range(size):
            if g[i] is None:
                opts = fixed[i] if fixed[i] is not None else values
                cand = []
                for v in opts:
                    g[i] = v
                    if ok(g, i):
                        cand.append(v)
                    g[i] = None
                if best is None or len(cand) < len(best[1]):
                    best = (i, cand)
                    if len(cand) < 2:
                        break
        if best is None:
            found.append(g.copy())
            return
        i, cand = best
        for v in cand:
            g[i] = v
            go(fixed)
            g[i] = None

    return go, found


def duo(p, date):
    edges = [(e["a"], e["b"], e["rel"]) for e in p["edges"]]
    check(p["n"] == 6 and all(_adj(6, a, b) and rel in "=x" for a, b, rel in edges), "duo shape")

    def ok(g, i):
        r, c = divmod(i, 6)
        for line in (g[r * 6:r * 6 + 6], g[c::6]):
            if line.count(0) > 3 or line.count(1) > 3:
                return False
            if any(line[k] is not None and line[k] == line[k + 1] == line[k + 2] for k in range(4)):
                return False
        return all(g[a] is None or g[b] is None or (g[a] == g[b]) == (rel == "=")
                   for a, b, rel in edges if i in (a, b))

    go, found = _count(36, (0, 1), ok)
    go([None if v is None else (v,) for v in p["givens"]])
    check(found == [p["solution"]], f"duo solutions: {len(found)}")


# ------------------------------------------------------------------ trail
def trail(p, date):
    n, path = p["n"], p["solution"]
    N = n * n
    num = {x["cell"]: x["k"] for x in p["numbers"]}
    K = len(num)
    walls = {frozenset((w["a"], w["b"])) for w in p["walls"]}
    nbr = {c: {d for d in range(N) if _adj(n, c, d) and frozenset((c, d)) not in walls} for c in range(N)}
    check(sorted(path) == list(range(N)) and all(b in nbr[a] for a, b in zip(path, path[1:])), "illegal path")
    check([num[c] for c in path if c in num] == list(range(1, K + 1)), "numbers out of order")
    check(num.get(path[0]) == 1 and num.get(path[-1]) == K, "endpoints")
    start = next(c for c, k in num.items() if k == 1)
    end = next(c for c, k in num.items() if k == K)
    masks = [sum(1 << d for d in nbr[c]) for c in range(N)]
    black = sum(1 << c for c in range(N) if (c // n + c % n) % 2 == 0)
    found = []

    # search BACKWARDS from K to 1
    def go(head, free, want, walk):
        if len(found) > 1:
            return
        if not free:
            found.append(walk[::-1])
            return
        options = masks[head] & free
        while options:
            bit = options & -options
            options ^= bit
            c = bit.bit_length() - 1
            rest = free ^ bit
            k = num.get(c)
            if k is not None and (k != want or (k == 1 and rest)):
                continue
            if rest:
                diff = (rest & black).bit_count() - (rest & ~black).bit_count()
                if diff not in ((0, -1) if black >> c & 1 else (0, 1)):
                    continue
                region, grown = 0, masks[c] & rest
                while grown != region:
                    region, m = grown, grown
                    while m:
                        low = m & -m
                        m ^= low
                        grown |= masks[low.bit_length() - 1] & rest
                if region != rest:
                    continue
                m, dead = rest & ~(1 << start), False
                while m and not dead:
                    low = m & -m
                    m ^= low
                    dead = (masks[low.bit_length() - 1] & (rest | bit)).bit_count() < 2
                if dead:
                    continue
            walk.append(c)
            go(c, rest, want - (k is not None), walk)
            walk.pop()

    go(end, ((1 << N) - 1) ^ (1 << end), K - 1, [end])
    check(found == [path], f"trail solutions: {len(found)}")


# ------------------------------------------------------------------ lineup
LINEUP_KEYS = {"matchId", "competition", "stage", "season", "date", "venue", "home", "away", "score", "side",
               "formation", "players"}


def lineup_puzzle(p, date=None):
    """Invariants every bank entry must satisfy (facts are checked at build time)."""
    where = p["matchId"]
    check(set(p) <= LINEUP_KEYS and p["side"] in ("home", "away"), f"{where}: keys")
    check("2011-01-01" <= p["date"] <= "2026-12-31", f"{where}: date")
    check(re.fullmatch(r"\d+-\d+( \((aet|\d+-\d+ pens|aet, \d+-\d+ pens)\))?", p["score"]), f"{where}: score")
    check(p["competition"] and p["season"] and p["home"] != p["away"], f"{where}: header")
    players = p["players"]
    starters, subs = players[:11], players[11:]
    check(len(starters) == 11 and all(x["started"] for x in starters), f"{where}: 11 starters")
    check([x["position"] for x in starters].count("GK") == 1 and starters[0]["position"] == "GK", f"{where}: keeper")
    check(len(subs) <= 7 and not any(x["started"] for x in subs), f"{where}: subs")
    minutes = [x["minuteOn"] for x in subs]
    check(minutes == sorted(minutes) and all(1 <= m <= 120 for m in minutes), f"{where}: minutes")
    check(len({(x["x"], x["y"]) for x in starters}) == 11, f"{where}: spots overlap")
    check(all(0 <= x["x"] <= 1 and 0 <= x["y"] <= 1 for x in starters), f"{where}: spots")
    check(sum(map(int, p["formation"].split("-"))) == 10, f"{where}: formation")
    check(len({x["name"] for x in players}) == len(players), f"{where}: duplicate player")
    for x in players:
        who = f"{where} {x['name']}"
        check(x["position"] in ("GK", "DF", "MF", "FW") and x["nationality"] and x["initials"], f"{who}: fields")
        check(x["accept"] and all(a == fold(a) and a for a in x["accept"]), f"{who}: accept")
        check(fold(x["name"]) in x["accept"], f"{who}: full name not accepted")
        check(x["career"] and all(c["club"] and re.fullmatch(r"\d{4}", c["from"]) and c.get("to", "9999") >= c["from"]
                                  for c in x["career"]), f"{who}: career")
        check([c["from"] for c in x["career"]][0] <= p["date"][:4], f"{who}: career starts after match")


# ------------------------------------------------------------------ chess
_CSV = {}


def chess_puzzle(p, date):
    if not _CSV:
        with DATA.open() as f:
            _CSV.update({r["id"]: r for r in csv.DictReader(f)})
    row = _CSV[p["id"]]
    board = chess.Board(row["fen"])
    check(row["moves"].split() == [p["lastMove"], *p["moves"]], "moves differ from database")
    board.push_uci(p["lastMove"])
    check(board.fen() == p["fen"] and board.is_valid(), "fen")
    for uci in p["moves"]:
        move = chess.Move.from_uci(uci)
        check(move in board.legal_moves, f"illegal {uci}")
        board.push(move)
    check(len(p["moves"]) % 2 == 1 and 2 <= len(p["moves"]) <= 8, "line length")
    check("mate" not in p["themes"] or board.is_checkmate(), "mate theme without mate")


# ------------------------------------------------------------------ posterior
def _lbinom(n, k):
    return gammaln(n + 1) - gammaln(k + 1) - gammaln(n - k + 1)


def _ll_norm(y, mu, sd):
    return sum(-0.5 * ((v - mu) / sd) ** 2 - np.log(sd) for v in y)


def _ll_pois(y, lam):
    return sum(v * np.log(lam) - lam - gammaln(v + 1) for v in y)


def _ll_binom(k, n, p):
    return k * np.log(p) + (n - k) * np.log1p(-p)


def simulate(name, q, g, size):
    """(samples of the target quantity or event indicator, log weights)."""
    if name == "beta_binomial":
        t = g.beta(q["a"], q["b"], size)
        return t, _ll_binom(q["k"], q["n"], t)
    if name == "beta_past":
        t = g.beta(q["a"], q["b"], size)
        return t, _ll_binom(q["k"], q["n"], t)
    if name == "normal_two_sample":
        mu1, mu2 = g.normal(q["m0"], q["s0"], (2, size))
        return mu1 > mu2, _ll_norm(q["y1"], mu1, q["sig"]) + _ll_norm(q["y2"], mu2, q["sig"])
    if name == "dirichlet":
        pw, pd, pl = g.dirichlet((1, 1, 1), size).T
        return pw > pl, q["w"] * np.log(pw) + q["d"] * np.log(pd) + q["l"] * np.log(pl)
    if name == "rate_ratio":
        l1, l2 = g.gamma(q["a"], 1 / q["b"], (2, size))
        ll = q["c1"] * np.log(l1) - l1 * q["t1"] + q["c2"] * np.log(l2) - l2 * q["t2"]
        return l1 > l2, ll
    if name == "gamma_poisson":
        t = g.gamma(q["a"], 1 / q["b"], size)
        return t, _ll_pois(q["y"], t)
    if name == "normal_known":
        t = g.normal(q["m0"], q["s0"], size)
        return t, _ll_norm(q["y"], t, q["sig"])
    if name == "normal_unknown":
        s = np.sqrt(q["b0"] / g.gamma(q["a0"], 1.0, size))
        t = g.normal(q["m0"], s / np.sqrt(q["k0"]))
        return t, _ll_norm(q["y"], t, s)
    if name == "uniform_pareto":
        t = q["xm"] * g.random(size) ** (-1 / q["alpha"])
        return t, np.where(t >= max(q["y"]), -len(q["y"]) * np.log(t), -np.inf)
    if name == "exp_censored":
        lam = g.gamma(q["a"], 1 / q["b"], size)
        ll = sum(np.log(lam) - lam * x for x in q["fails"]) - q["cens"] * q["stop"] * lam
        return 1000 * lam, ll + 0 * lam
    if name == "hierarchical":
        mu = g.normal(q["m0"], q["s0"], size)
        theta = [g.normal(mu, q["tau"]) for _ in q["y"]]
        return theta[q["j"]], sum(_ll_norm([y], th, q["sig"]) for y, th in zip(q["y"], theta))
    if name == "order_stat":
        lam = g.gamma(q["a"], 1 / q["b"], size)
        return lam, (np.log(lam) - lam * q["t"] * (q["n"] - q["k"] + 1)
                     + (q["k"] - 1) * np.log(-np.expm1(-lam * q["t"])))
    if name == "two_sample":
        p1, p2 = g.random(size), g.random(size)
        return p1 > p2, _ll_binom(q["k1"], q["n1"], p1) + _ll_binom(q["k2"], q["n2"], p2)
    if name == "bayes_factor":
        null = g.random(size) < q["pi0"]
        p = np.where(null, q["p0"], g.random(size))
        return null, _ll_binom(q["k"], q["n"], p)
    if name == "change_point":
        y = q["y"]
        tau = g.integers(1, len(y), size)
        ll = sum(_ll_pois([v], np.where(t < tau, q["l1"], q["l2"])) for t, v in enumerate(y))
        return tau <= q["s"], ll
    if name == "mark_recapture":
        M, n, m = q["M"], q["n"], q["m"]
        N = g.integers(M, q["hi"] + 1, size)
        ok = N - M >= n - m
        safe = np.where(ok, N, M + n)
        return N > q["t"], np.where(ok, _lbinom(safe - M, n - m) - _lbinom(safe, n), -np.inf)
    if name == "regression_mean":
        th = g.normal(q["mu"], q["tau"], size)
        return g.normal(th, q["sig"]) > q["thr"], _ll_norm([q["y"]], th, q["sig"])
    if name == "predictive_binomial":
        t = g.beta(q["a"], q["b"], size)
        return g.binomial(q["m"], t) >= q["s"], _ll_binom(q["k"], q["n"], t)
    if name == "predictive_poisson":
        lam = g.gamma(q["a"], 1 / q["b"], size)
        return g.poisson(lam) >= q["s"], _ll_pois(q["y"], lam)
    raise ValueError(name)


def posterior_puzzle(p, date):
    check(len(p["rounds"]) == 3, "rounds")
    check({r["type"] for r in p["rounds"]} == {"interval", "probability"}, "types not mixed")
    specs, _ = posterior.specs(date)
    for i, (rnd, (name, spec)) in enumerate(zip(p["rounds"], specs)):
        where = f"{date} round {i} ({name})"
        check(rnd["prompt"] == spec["prompt"] and rnd["data"] == spec["data"], f"{where}: not reproducible")
        for text in (rnd["prompt"], rnd["explain"]):
            check("$$" not in text and text.count("$") % 2 == 0 and text.count("{") == text.count("}"), f"{where}: bad TeX")
        g = np.random.default_rng(seed_int("validate", f"{date}/{i}"))
        xs, lws = zip(*(simulate(name, spec["params"], g, 500_000) for _ in range(6)))
        x, lw = np.concatenate(xs), np.concatenate(lws)
        w = np.exp(lw - lw.max())
        w /= w.sum()
        ess = 1 / np.sum(w**2)
        check(ess > 2000, f"{where}: ESS {ess:.0f}")

        def agrees(truth, est):
            tol = 5 * np.sqrt(truth * (1 - truth) / ess) + 5e-4
            check(abs(est - truth) <= tol, f"{where}: {est:.4f} vs {truth:.4f} (tol {tol:.4f})")

        if rnd["type"] == "probability":
            check(0 < rnd["answer"] < 1, "range")
            agrees(rnd["answer"], float(w[x].sum()))
        else:
            check(rnd["min"] < rnd["lo"] < rnd["hi"] < rnd["max"] and rnd["step"] > 0, f"{where}: bounds")
            check(all(d["y"] >= 0 for d in rnd["density"]), f"{where}: density")
            agrees(0.1, float(w[x <= rnd["lo"]].sum()))
            agrees(0.9, float(w[x <= rnd["hi"]].sum()))


CHECKS = {"crowns": crowns, "duo": duo, "trail": trail, "lineup": lineup_puzzle,
          "chess": chess_puzzle, "posterior": posterior_puzzle}


def validate(games):
    bank = lineup.bank()
    check(len({p["matchId"] for p in bank}) == len(bank), "duplicate matchId in bank")
    for p in bank:
        lineup_puzzle(p)
    check(games["version"] == 1, "version")
    dates = [d["date"] for d in games["days"]]
    check(dates == sorted(set(dates), reverse=True), "days not newest first")
    for day in games["days"]:
        check(set(day) == {"date", *CHECKS}, "keys")
        for name, fn in CHECKS.items():
            try:
                fn(day[name], day["date"])
            except AssertionError as e:
                raise AssertionError(f"{day['date']} {name}: {e}") from None


if __name__ == "__main__":
    with open(sys.argv[1]) as f:
        data = json.load(f)
    validate(data)
    print(f"OK: {len(data['days'])} days verified")
