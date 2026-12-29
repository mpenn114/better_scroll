"""python -m pipeline --out out/feed.json [--previous out/previous_feed.json]"""
import argparse
import json
import logging
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import yaml

from .about import tag
from .dedupe import buzz, cluster
from .embed import (DIM, NEWS_OFF, NEWS_ON, OFF_TOPIC, ON_TOPIC, add_embeddings, emb_version,
                    on_topic)
from .fetch import fetch_all
from .merge import MAX_BYTES, MAX_ITEMS, load_previous, retain, select
from .text import iso

SOURCES_PATH = Path(__file__).with_name("sources.yaml")
FIELDS = ("id", "url", "title", "summary", "source", "sourceName", "topic", "kind",
          "authors", "publishedAt", "firstSeen", "image", "buzz", "alsoIn", "emb", "lang", "about")
log = logging.getLogger("pipeline")


def load_config() -> dict:
    return yaml.safe_load(SOURCES_PATH.read_text(encoding="utf-8"))


def dumps(feed: dict) -> str:
    return json.dumps(feed, ensure_ascii=False, separators=(",", ":"))


def build_feed(new: list[dict], previous: list[dict], config: dict, now: datetime, version: str) -> dict:
    """Merge, embed, cluster, score and select. `new` and `previous` carry private `_` keys."""
    sources = {s["slug"]: s for s in config["sources"]}
    known = {it["id"]: it for it in previous}
    for it in new:
        old = known.get(it["id"])
        if it["kind"] == "paper":
            it["firstSeen"] = (old or {}).get("firstSeen") or (old or {}).get("publishedAt") or iso(now)
        if old and old.get("emb") and (old["title"], old["summary"]) == (it["title"], it["summary"]):
            it["emb"] = old["emb"]
        if old:
            # The fresh copy wins, but keeps cluster links, first-seen date and strongest signal.
            it["_prev"] = True
            it["publishedAt"] = min(it["publishedAt"], old["publishedAt"])
            it["_buzz"] = max(it["_buzz"], old["_buzz"])
            if old.get("alsoIn"):
                it["alsoIn"] = old["alsoIn"]
    fresh_ids = {it["id"] for it in new}
    items = retain(tag(new + [it for it in previous if it["id"] not in fresh_ids], sources), sources, now)
    computed = add_embeddings(items)
    log.info("embedded %d of %d items", computed, len(items))
    items = cluster(items, {k: s["weight"] for k, s in sources.items()})
    for it in items:
        it["buzz"] = buzz(it)
    limit = MAX_ITEMS
    while True:
        chosen = select(items, sources, now, limit)
        feed = {"version": 1, "generatedAt": iso(now), "embVersion": version, "embDim": DIM,
                "items": [{k: it[k] for k in FIELDS if k in it} for it in chosen]}
        if len(dumps(feed).encode()) <= MAX_BYTES or limit <= 50:
            return feed
        limit -= 25


def filter_topics(new: list[dict], previous: list[dict], config: dict) -> tuple[list[dict], list[dict]]:
    """Drop off-topic items from sources with `topic_filter` (true: tech/science, news: current affairs)."""
    off: set[tuple[str, str]] = set()
    for mode, anchors in ((True, (ON_TOPIC, OFF_TOPIC)), ("news", (NEWS_ON, NEWS_OFF))):
        flagged = {s["slug"] for s in config["sources"] if s.get("topic_filter") == mode}
        # AI matches from tech/discussion sources are always kept.
        titles = sorted({it["title"] for it in new + previous if it["source"] in flagged
                         and not (mode is True and re.search(config["ai_regex"], it["title"], re.I))})
        if titles:
            off |= {(s, t) for t, ok in zip(titles, on_topic(titles, *anchors)) if not ok for s in flagged}
    log.info("topic filter dropped: %s", sorted({t for _, t in off}))

    def keep(it):
        return (it["source"], it["title"]) not in off

    return [i for i in new if keep(i)], [i for i in previous if keep(i)]


def summarise(results: dict) -> int:
    ok = 0
    log.info("%-22s %7s %5s %6s  %s", "source", "entries", "kept", "secs", "status")
    for slug, r in results.items():
        ok += r["status"] == "ok"
        log.info("%-22s %7d %5d %6.1f  %s", slug, r["entries"], len(r["items"]), r["seconds"], r["status"])
    log.info("%d/%d sources succeeded", ok, len(results))
    return ok


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="pipeline")
    ap.add_argument("--out", required=True)
    ap.add_argument("--previous")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.WARNING, format="%(message)s", stream=sys.stderr)
    log.setLevel(logging.INFO)
    start = time.monotonic()
    now = datetime.now(timezone.utc)
    config = load_config()
    version = emb_version()
    results = fetch_all(config, now)
    if summarise(results) * 3 < len(results):
        log.error("too many sources failed; not writing a feed")
        return 1
    new = [it for r in results.values() for it in r["items"]]
    previous = load_previous(args.previous, version)
    new, previous = filter_topics(new, previous, config)
    feed = build_feed(new, previous, config, now, version)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(out.suffix + ".tmp")
    tmp.write_text(dumps(feed), encoding="utf-8")
    tmp.replace(out)
    log.info("wrote %s: %d items, %d bytes, %.0f s", out, len(feed["items"]), out.stat().st_size, time.monotonic() - start)
    return 0


if __name__ == "__main__":
    sys.exit(main())
