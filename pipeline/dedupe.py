"""Dedupe by URL / title and cluster the same story across sources."""
import re

import numpy as np

from .embed import unpack
from .text import parse_iso

WINDOW_HOURS = 40
# Cosine in the 48-d centred space. Either very similar, or fairly similar and sharing title words.
STRONG_SIM, WEAK_SIM = 0.93, 0.74
_STOP = set("a an and are as at be by for from has have how in is it its new of on or says say that the their "
            "this to up v vs was what who why will with after over into out more could does do so far".split())
# Words too common in one beat to show that two headlines are about the same event.
_GENERIC = set("premier league season england world cup test team match chess cricket football ai uk day year "
               "rapid open women men aged dies south africa australia zealand new india united city".split())
_STOP_ES = set("a al con de del el en es la las lo los para por que se su sus un una y o no como más qué cómo".split())
# Same outlet, same day: follow-ups on one incident.
SAME_OUTLET_SIM, SAME_OUTLET_HOURS = 0.76, 12
# Politics & current affairs may absorb into tech/ai: the more specific topic represents the story.
_FAMILY = {"politics": "tech", "ai": "tech", "tech": "tech", "stats": "stats", "ml": "stats"}


def title_tokens(title: str, lang: str | None = None) -> set[str]:
    pattern, stop = (r"[^\W_]+", _STOP_ES) if lang == "es" else (r"[a-z0-9]+", _STOP)
    return {w for w in re.findall(pattern, title.lower().replace("'s", "")) if w not in stop and (len(w) > 1 or w.isdigit())}


def _jaccard(a: set, b: set) -> float:
    return len(a & b) / len(a | b) if a | b else 0.0


def _numbers(tokens: set) -> set:
    return {t for t in tokens if t.isdigit() or t in ("one", "two", "three", "four", "five")}


def same_story(a: dict, b: dict, ta: set, tb: set, sim: float) -> bool:
    """a and b are items; near-identical titles always match, otherwise news from different outlets."""
    if a.get("lang") != b.get("lang"):  # never merge Spanish reading material with the English story
        return False
    jac = _jaccard(ta, tb)
    na, nb = _numbers(ta), _numbers(tb)
    if na and nb and na != nb:  # "day 2" vs "day 3", "part 1" vs "part 2"
        return False
    hours = abs((parse_iso(a["publishedAt"]) - parse_iso(b["publishedAt"])).total_seconds()) / 3600
    if len(ta) >= 4 and jac >= 0.8 and hours <= 96:
        return True
    if _FAMILY.get(a["topic"], a["topic"]) != _FAMILY.get(b["topic"], b["topic"]):
        return False
    if "paper" in (a["kind"], b["kind"]) or bool(ta & {"women", "womens"}) != bool(tb & {"women", "womens"}):
        return False
    if outlet(a["sourceName"]) == outlet(b["sourceName"]):
        return (a["kind"] == b["kind"] == "news" and hours <= SAME_OUTLET_HOURS and sim >= SAME_OUTLET_SIM
                and len((ta & tb) - _GENERIC) >= 2)
    if outlet(b["sourceName"]) in {outlet(x["sourceName"]) for x in a.get("alsoIn", [])}:
        return False
    if hours > WINDOW_HOURS:
        return False
    shared = len(ta & tb)
    if len((ta & tb) - _GENERIC) < 2:
        return False
    if a.get("lang") == "es":  # similarity is less reliable in Spanish, so also ask for more shared words
        return sim >= WEAK_SIM and shared >= 4 and jac >= 0.35
    return (sim >= STRONG_SIM and shared >= 2) or (sim >= WEAK_SIM and shared >= 3 and jac >= 0.2)


def cluster(items: list[dict], weights: dict[str, float]) -> list[dict]:
    """Merge duplicates. Items already in the previous feed (`_prev`) stay representatives."""
    by_id: dict[str, dict] = {}
    for it in items:
        other = by_id.get(it["id"])
        if other is None:
            by_id[it["id"]] = it
            continue
        first, second = sorted((other, it), key=lambda i: (i["topic"] == "politics", not i.get("_prev")))
        first["_buzz"] = max(first.get("_buzz", 0), second.get("_buzz", 0))
        by_id[it["id"]] = first
    order = sorted(by_id.values(), key=lambda i: (i["topic"] == "politics", not i.get("_prev"), -weights.get(i["source"], 1.0),
                                                   "image" not in i, i["publishedAt"], i["id"]))
    aliases = {a["url"]: rep for rep in order for a in rep.get("alsoIn", [])}
    reps: list[dict] = []
    tokens: list[set] = []
    vecs = np.zeros((len(order), len(unpack(order[0]["emb"])) if order else 0), dtype=np.float32)
    for it in order:
        v, t = unpack(it["emb"]), title_tokens(it["title"], it.get("lang"))
        known = aliases.get(it["url"])
        if known is not None and known is not it:
            known["_buzz"] = max(known.get("_buzz", 0), it.get("_buzz", 0))
            continue
        match = None
        if reps:
            sims = vecs[: len(reps)] @ v
            for i in np.argsort(-sims):
                if same_story(reps[i], it, tokens[i], t, float(sims[i])):
                    match = reps[i]
                    break
        if match is None:
            vecs[len(reps)] = v
            reps.append(it)
            tokens.append(t)
            continue
        also = match.setdefault("alsoIn", [])
        for entry in [{"sourceName": it["sourceName"], "url": it["url"]}, *it.get("alsoIn", [])]:
            if entry["url"] != match["url"] and entry["url"] not in {a["url"] for a in also}:
                also.append(entry)
        match["_buzz"] = max(match.get("_buzz", 0), it.get("_buzz", 0))
        match.setdefault("image", it.get("image"))
        if not match["image"]:
            del match["image"]
        if not match["summary"]:
            match["summary"] = it["summary"]
        if not also:
            del match["alsoIn"]
    return reps


def outlet(name: str) -> str:
    """BBC Football and BBC Premier League are one outlet, etc."""
    words = name.removeprefix("The ").split()
    return words[0] if words else name


def buzz(item: dict) -> float:
    others = {outlet(a["sourceName"]) for a in item.get("alsoIn", [])} - {outlet(item["sourceName"])}
    coverage = 1 - 0.55 ** len(others)
    return round(1 - (1 - coverage) * (1 - item.get("_buzz", 0)), 3)
