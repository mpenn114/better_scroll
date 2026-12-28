"""Text cleaning, URL canonicalisation, ids and dates."""
import hashlib
import html
import re
from datetime import datetime, timezone
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from bs4 import BeautifulSoup

_TRACKING = re.compile(r"^(utm_|at_|ns_|mc_)|^(fbclid|gclid|cmp|ref|rss|ocid|smid|cid|guccounter|sref)$", re.I)
_BOILERPLATE = [
    re.compile(p, re.I | re.S)
    for p in (
        r"\s*Continue reading\b.{0,250}$",
        r"\s*The post .{0,300}? (first appeared|appeared first) on .*$",
        r"\s*\[(…|\.\.\.|&#8230;)\]\s*$",
        r"\s*Read (more|the full (story|article))\b.{0,60}$",
        r"\s*\d+ posts? - \d+ participants?.*$",
    )
]


def clean(raw: str) -> str:
    """HTML (possibly double escaped) to single-line plain text."""
    if not raw:
        return ""
    s = raw
    if re.search(r"&lt;/?[a-z]", s, re.I):
        s = html.unescape(s)
    if re.search(r"<[a-zA-Z/!]", s):
        soup = BeautifulSoup(s, "html.parser")
        for t in soup(["script", "style", "figure", "figcaption"]):
            t.decompose()
        for t in soup.find_all(["p", "br", "li", "div", "h1", "h2", "h3"]):
            t.append(" ")
        s = soup.get_text("")
    s = re.sub(r"\s+", " ", html.unescape(s)).strip()
    for pat in _BOILERPLATE:
        s = pat.sub("", s).strip()
    return s


def truncate(s: str, limit: int = 400) -> str:
    if len(s) <= limit:
        return s
    cut = s[: limit - 1]
    end = max(cut.rfind(". "), cut.rfind("? "), cut.rfind("! "))
    if end > limit * 0.5:
        return cut[: end + 1]
    return cut[: cut.rfind(" ")].rstrip(",;:-") + "…"


def canonical_url(url: str) -> str | None:
    """Canonical http(s) URL without tracking parameters or fragment; None if unusable."""
    try:
        p = urlsplit((url or "").strip())
        port = p.port
    except ValueError:
        return None
    if p.scheme.lower() not in ("http", "https") or not p.hostname:
        return None
    host = p.hostname.lower() + (f":{port}" if port and port not in (80, 443) else "")
    query = urlencode([(k, v) for k, v in parse_qsl(p.query, keep_blank_values=True) if not _TRACKING.search(k)])
    return urlunsplit((p.scheme.lower(), host, p.path or "/", query, ""))


def item_id(url: str) -> str:
    m = re.match(r"https?://arxiv\.org/abs/(.+?)(v\d+)?$", url)
    if m:
        return "arxiv:" + m.group(1)
    return hashlib.sha1(re.sub(r"^https?://(www\.)?", "", url).rstrip("/").encode()).hexdigest()[:16]


def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_iso(s: str) -> datetime:
    d = datetime.fromisoformat(s.replace("Z", "+00:00"))
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
