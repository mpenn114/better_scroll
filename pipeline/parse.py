"""Turn feed / API responses into raw item dicts. Pure functions, no network."""
import calendar
import math
import re
from datetime import datetime, timedelta, timezone

import feedparser

from .about import football_paper
from .text import canonical_url, clean, in_language, item_id, iso, truncate

LIFETIME_DAYS = {"news": 4, "discussion": 4, "blog": 21, "paper": 21}


def checked_date(dt: datetime | None, now: datetime, kind: str, max_age_days: int | None = None) -> str | None:
    """None for undated, far-future or expired entries; slight future dates are clamped."""
    if dt is None or dt > now + timedelta(hours=12) or dt < now - timedelta(days=max_age_days or LIFETIME_DAYS[kind]):
        return None
    return iso(min(dt, now))


def _entry_date(e) -> datetime | None:
    t = e.get("published_parsed") or e.get("updated_parsed")
    if not t or t.tm_year < 2000:
        return None
    return datetime.fromtimestamp(calendar.timegm(t), timezone.utc)


def _image(e) -> str | None:
    cands = []
    for m in list(e.get("media_content", [])) + list(e.get("media_thumbnail", [])) + list(e.get("enclosures", [])):
        url = m.get("url") or m.get("href")
        kind = m.get("type") or m.get("medium") or ""
        if not url or (kind and not kind.startswith("image")):
            continue
        if not kind and re.search(r"\.(mp3|mp4|m4a)(\?|$)", url):
            continue
        try:
            width = int(m.get("width") or 500)
        except ValueError:
            width = 500
        cands.append((abs(width - 640), url))
    for _, url in sorted(cands, key=lambda c: c[0]):
        if url.startswith(("https://", "http://")):
            return url
    return None


def relevance(title: str, abstract: str, cfg: dict) -> int:
    score = 0
    for pat, w in cfg["keywords"].items():
        if re.search(pat, title, re.I):
            score += 2 * w
        elif re.search(pat, abstract, re.I):
            score += w
    return score


def make_item(src: dict, *, url: str, title: str, summary: str, published: str, **extra) -> dict:
    item = {
        "id": item_id(url), "url": url, "title": title, "summary": summary,
        "source": src["slug"], "sourceName": src["name"], "topic": src["topic"], "kind": src["kind"],
        "publishedAt": published,
    }
    item.update({k: v for k, v in {**extra, "lang": src.get("lang")}.items() if v})
    return item


def _finish_papers(scored: list[tuple[int, dict]], src: dict) -> list[dict]:
    scored.sort(key=lambda s: (s[0], s[1]["publishedAt"]), reverse=True)
    out = []
    for score, it in scored[: src["max_items"]]:
        it["_buzz"] = round(min(0.6, max(0, score - 3) / 20), 3)
        out.append(it)
    return out


def parse_feed(content: bytes, src: dict, config: dict, now: datetime) -> tuple[int, list[dict]]:
    """Returns (number of entries in the feed, accepted items)."""
    feed = feedparser.parse(content)
    if src.get("type") == "arxiv":
        return len(feed.entries), _parse_arxiv(feed, src, config, now)
    out = []
    entries = sorted(feed.entries, key=lambda e: _entry_date(e) or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
    position = {id(e): i for i, e in enumerate(feed.entries)}
    for e in entries:
        url = canonical_url(e.get("link", ""))
        title = clean(e.get("title", ""))
        published = checked_date(_entry_date(e), now, src["kind"], src.get("max_age_days"))
        if not url or not title or not published:
            continue
        raw = e.get("summary", "") or (e.get("content") or [{}])[0].get("value", "")
        points = None
        if "hnrss.org" in src["url"]:
            m = re.search(r"Points:\s*(\d+)", raw)
            points = int(m.group(1)) if m else None
            raw = "" if "Article URL:" in raw else raw
        summary = truncate(clean(raw))
        hay = f"{title} {summary} {url}"
        shared = "global_exclude_es" if src.get("lang") == "es" else "global_exclude"
        excluded = [p for p in (src.get("exclude"), config.get(shared) if src["kind"] == "news" or shared.endswith("_es") else None) if p]
        tags = [t.get("term", "") for t in e.get("tags", [])] if src["kind"] == "news" else []
        if any(re.search(p, x, re.I) for p in excluded for x in (title, url)) \
                or any(t in ("Letters", "Cartoons", "Crosswords", "Betting") for t in tags):
            continue
        terms = [t.get("term", "") for t in e.get("tags", [])]
        if src.get("tags") and terms and not any(re.search(src["tags"], t, re.I) for t in terms):
            continue
        if not in_language(f"{title}. {summary}", src.get("lang")):
            continue
        if src.get("include") and not re.search(src["include"], hay, re.I):
            continue
        item = make_item(src, url=url, title=title, summary=summary, published=published,
                         image=_image(e), authors=_authors(e) if src["kind"] in ("paper", "blog") else None)
        if src.get("ai_reroute") and re.search(config["ai_regex"], title):
            item["topic"] = "ai"
        buzz = 0.0
        if points:
            buzz = min(1.0, max(0.0, math.log(points / 100) / math.log(12)))
        elif src["kind"] == "news":
            buzz = 0.25 * max(0.0, 1 - position[id(e)] / 15)
        item["_buzz"] = round(buzz, 3)
        out.append(item)
        if len(out) >= src["max_items"]:
            break
    return len(feed.entries), out


def _authors(e) -> list[str] | None:
    names = [clean(a.get("name", "")) for a in e.get("authors", [])]
    names = [n for n in names if n and "@" not in n]
    return names[:12] or None


def _parse_arxiv(feed, src, config, now) -> list[dict]:
    scored = []
    for e in feed.entries:
        url = canonical_url(re.sub(r"v\d+$", "", e.get("id", "")).replace("http://", "https://"))
        title, abstract = clean(e.get("title", "")), re.sub(r"\s+", " ", e.get("summary", "")).strip()
        published = checked_date(_entry_date({"published_parsed": e.get("published_parsed")}), now, "paper", src.get("max_age_days"))
        if not url or not title or not published:
            continue
        if src.get("football_only"):
            category = e.get("arxiv_primary_category", {}).get("term", "")
            if football_paper(title, abstract, category):
                item = make_item(src, url=url, title=title, summary=abstract, published=published, authors=_authors(e))
                if category.startswith("cs.") or category == "stat.ML":
                    item["topic"] = "ml"
                scored.append((0, item))  # no relevance score: the newest are kept
            continue
        cfg = config["relevance"]
        if src.get("bayes_share"):
            cfg = {"keywords": {**cfg["keywords"], **config["theory_keywords"]}}
        score = relevance(title, abstract, cfg)
        if score >= config["relevance"]["min_score"]:
            scored.append((score, make_item(src, url=url, title=title, summary=abstract,
                                            published=published, authors=_authors(e))))
    if src.get("bayes_share"):
        quota = int(src["max_items"] * src["bayes_share"])
        groups = ([], [])
        for s in scored:
            groups[bool(re.search(config["bayes_regex"], f"{s[1]['title']} {s[1]['summary']}", re.I))].append(s)
        other, bayes = groups
        return (_finish_papers(bayes, {**src, "max_items": quota})
                + _finish_papers(other, {**src, "max_items": src["max_items"] - quota}))
    return _finish_papers(scored, src)


def parse_crossref(data: dict, src: dict, config: dict, now: datetime) -> tuple[int, list[dict]]:
    works = data["message"]["items"]
    scored = []
    for w in works:
        url = canonical_url(w.get("URL", ""))
        title = clean(" ".join(w.get("title") or []))
        try:
            created = datetime.fromisoformat(w["created"]["date-time"].replace("Z", "+00:00"))
        except (KeyError, ValueError):
            continue
        published = checked_date(created, now, "paper", src.get("max_age_days"))
        if not url or not title or not published:
            continue
        abstract = re.sub(r"^Abstract\s*", "", clean(w.get("abstract", "").replace("jats:", "")))
        authors = [" ".join(filter(None, [a.get("given"), a.get("family")])) for a in w.get("author", [])][:12]
        if src.get("football_only") and not football_paper(title, abstract):
            continue
        scored.append((0 if src.get("football_only") else relevance(title, abstract, config["relevance"]),
                       make_item(src, url=url, title=title, summary=abstract, published=published, authors=authors)))
    return len(works), _finish_papers(scored, src)
