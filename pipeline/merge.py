"""Previous-feed loading, retention and topic-balanced selection."""
import json
import logging
import math
from datetime import datetime, timedelta
from itertools import zip_longest
from pathlib import Path

from .about import story_names
from .dedupe import outlet, title_tokens
from .parse import LIFETIME_DAYS
from .text import canonical_url, in_language, parse_iso

MAX_ITEMS = 630
MAX_BYTES = 1_500_000
TOPIC_CAPS = {"football": 80, "cricket": 60, "chess": 50, "ai": 110, "tech": 80, "stats": 160, "ml": 90, "politics": 38, "spanish": 28}
TOPIC_FLOORS = {"football": 40, "cricket": 30, "chess": 30, "ai": 60, "tech": 40, "stats": 80, "ml": 40, "politics": 36, "spanish": 28}
# Within politics: share for UK politics sources (group: ukpol), and most items per outlet in each half.
UKPOL_SHARE, OUTLET_CAP = 0.5, 8
# Most Spanish items per outlet, so that the most prolific one does not fill the topic.
SPANISH_OUTLET_CAP = 8
# Spanish places per interest (the subjects are the items' `about`). Unfilled places go to the other
# interests in this order; politics never takes more than its own share.
SPANISH_QUOTAS = {"football": 8, "ai": 8, "stats": 5, "chess": 3, "politics": 4}
_SPANISH_GROUP = {"tech": "ai", "ml": "ai"}
# Football analytics papers are scarce, so they are kept much longer than other papers, outside the topic caps.
FOOTBALL_PAPER_DAYS, FOOTBALL_PAPER_CAP = 180, 45
REQUIRED = ("id", "url", "title", "summary", "source", "sourceName", "topic", "kind", "publishedAt", "buzz")
log = logging.getLogger("pipeline")


def load_previous(path: str | None, version: str) -> list[dict]:
    """Items from the previous feed; [] if missing or corrupt. Keeps embeddings only for the same version."""
    if not path or not Path(path).is_file():
        return []
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        items = []
        for raw in data["items"]:
            if not all(k in raw for k in REQUIRED) or raw["kind"] not in LIFETIME_DAYS \
                    or raw["topic"] not in TOPIC_CAPS or canonical_url(raw["url"]) is None:
                continue
            parse_iso(raw["publishedAt"])
            if "firstSeen" in raw:
                parse_iso(raw["firstSeen"])
            it = dict(raw, _prev=True, _buzz=0.0)
            # Coverage is recomputed from alsoIn; keep the rest of the old signal.
            it["_buzz"] = float(it.pop("buzz")) if not it.get("alsoIn") else 0.25
            if data.get("embVersion") != version:
                it.pop("emb", None)
            items.append(it)
        return items
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as e:
        log.warning("ignoring unreadable previous feed: %s", e)
        return []


def seen_date(item: dict) -> str:
    """Date used for retention and recency: firstSeen for papers, publishedAt otherwise."""
    return (item.get("firstSeen") if item["kind"] == "paper" else None) or item["publishedAt"]


def is_football_paper(item: dict) -> bool:
    return item["kind"] == "paper" and item.get("about") == "football"


def retain(items: list[dict], sources: dict[str, dict], now: datetime) -> list[dict]:
    """Drop expired items and items from sources no longer configured."""
    def alive(it):
        if is_football_paper(it):
            return parse_iso(seen_date(it)) >= now - timedelta(days=FOOTBALL_PAPER_DAYS)
        life = LIFETIME_DAYS[it["kind"]]
        if parse_iso(seen_date(it)) >= now - timedelta(days=life):
            return True
        # Still young enough to be re-ingested: keep it, so that it is not later reported as newly seen.
        limit = sources[it["source"]].get("max_age_days", life)
        return parse_iso(it["publishedAt"]) >= now - timedelta(days=limit)

    return [it for it in items
            if it["source"] in sources and alive(it)
            and in_language(f"{it['title']}. {it['summary']}", sources[it["source"]].get("lang"))]


def priority(item: dict, weight: float, now: datetime) -> float:
    age = max(0.0, (now - parse_iso(seen_date(item))).total_seconds() / 86400)
    half_life = LIFETIME_DAYS[item["kind"]] / 3
    covered = 0.5 if item["topic"] == "politics" and item.get("alsoIn") else 0.0  # key headlines first
    return weight * math.exp(-0.7 * age / half_life) + 0.8 * item["buzz"] + covered


def balance_politics(ranked: list[dict], sources: dict[str, dict]) -> list[dict]:
    """Top items, half UK politics and half other news (either fills a shortfall), capped per outlet."""
    cap = TOPIC_CAPS["politics"]
    outlets: dict[tuple[str, bool], int] = {}
    groups: tuple[list, list] = ([], [])
    for it in ranked:
        uk = sources[it["source"]].get("group") == "ukpol"
        name = (outlet(sources[it["source"]]["name"]), uk)
        if outlets.get(name, 0) < OUTLET_CAP:
            outlets[name] = outlets.get(name, 0) + 1
            groups[uk].append(it)
    other, uk = groups
    half = int(cap * UKPOL_SHARE)
    n_uk = min(len(uk), max(half, cap - len(other)))
    return uk[:n_uk] + other[: cap - n_uk]


def balance_spanish(ranked: list[dict], sources: dict[str, dict]) -> list[dict]:
    """A set number per interest, taking the outlets of each in turn, and one place per political story."""
    groups: dict[str, dict[str, list]] = {g: {} for g in SPANISH_QUOTAS}
    stories: set[str] = set()
    for it in ranked:
        group = _SPANISH_GROUP.get(it.get("about"), it.get("about"))
        if group not in groups:
            continue
        if group == "politics":
            names = story_names(it["title"])
            if names & stories:
                continue
            stories |= names
        groups[group].setdefault(outlet(sources[it["source"]]["name"]), []).append(it)
    queues = {g: [it for turn in zip_longest(*by.values()) for it in turn if it] for g, by in groups.items()}
    taken = {g: 0 for g in queues}
    outlets: dict[str, int] = {}
    out: list[dict] = []

    def take(group: str) -> bool:
        queue = queues[group]
        while taken[group] < len(queue):
            it = queue[taken[group]]
            taken[group] += 1
            name = outlet(sources[it["source"]]["name"])
            if outlets.get(name, 0) < SPANISH_OUTLET_CAP:
                outlets[name] = outlets.get(name, 0) + 1
                out.append(it)
                return True
        return False

    for group, quota in SPANISH_QUOTAS.items():
        for _ in range(quota):
            take(group)
    spare = [g for g in SPANISH_QUOTAS if g != "politics"]
    while len(out) < TOPIC_CAPS["spanish"] and spare:
        spare = [g for g in spare if len(out) < TOPIC_CAPS["spanish"] and take(g)]
    return out


def football_papers(items: list[dict]) -> list[dict]:
    """The newest ones. A journal article that is also on arXiv is dropped for the open preprint."""
    out: list[dict] = []
    titles: list[set] = []
    for it in sorted(filter(is_football_paper, items), key=lambda i: ("arxiv.org" not in i["url"], i["id"])):
        t = title_tokens(it["title"])
        if not any(len(t & u) >= 0.8 * len(t | u) for u in titles):
            out.append(it)
            titles.append(t)
    return sorted(out, key=lambda i: (seen_date(i), i["id"]), reverse=True)[:FOOTBALL_PAPER_CAP]


def select(items: list[dict], sources: dict[str, dict], now: datetime, limit: int = MAX_ITEMS) -> list[dict]:
    ranked = sorted(items, key=lambda i: (-priority(i, sources[i["source"]]["weight"], now), i["id"]))
    football = football_papers(ranked)
    ranked = [i for i in ranked if not is_football_paper(i)]
    per_source: dict[str, int] = {}
    pools: dict[str, list] = {t: [] for t in TOPIC_CAPS}
    for it in ranked:
        slug = it["source"]
        if per_source.get(slug, 0) < 3 * sources[slug]["max_items"] and len(pools[it["topic"]]) < TOPIC_CAPS[it["topic"]]:
            per_source[slug] = per_source.get(slug, 0) + 1
            pools[it["topic"]].append(it)
    pools["politics"] = balance_politics(
        [it for it in ranked if it["topic"] == "politics"
         and it["source"] in sources], sources)
    pools["spanish"] = balance_spanish([it for it in ranked if it["topic"] == "spanish"], sources)
    chosen = football + [it for t, pool in pools.items() for it in pool[: TOPIC_FLOORS[t]]]
    rest = [it for t, pool in pools.items() for it in pool[TOPIC_FLOORS[t]:]]
    rest.sort(key=lambda i: (-priority(i, sources[i["source"]]["weight"], now), i["id"]))
    chosen += rest[: max(0, limit - len(chosen))]
    chosen = chosen[:limit]
    return sorted(chosen, key=lambda i: (i["publishedAt"], i["id"]), reverse=True)
