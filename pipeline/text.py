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


_ENGLISH = set("the of and to is are was were for with that this it on in an be by from as at have has not what how why".split())
_FOREIGN = set("le la les des du de est une un pour qui que dans sur pas nous il elle aux ce cette ou avec "
               "der das und ist nicht ein eine von mit zu auf el los las una por para con del como".split())


def is_english(text: str) -> bool:
    """Cheap language check: mostly Latin script, and not dominated by French/German/Spanish function words."""
    letters = [c for c in text if c.isalpha()]
    if letters and sum(ord(c) > 0x24F and not 0x370 <= ord(c) <= 0x3FF for c in letters) > 0.2 * len(letters):
        return False
    words = re.findall(r"[^\W\d_]+", text.lower())
    foreign = sum(w in _FOREIGN for w in words)
    return foreign < 2 or foreign <= sum(w in _ENGLISH for w in words)


_SPANISH = set("de la el los las que en y un una por para con del se al es su lo como más pero sus".split())


_CATALAN = set("amb els és com dels als més aquest aquesta però i l d s".split())


def is_spanish(text: str) -> bool:
    """Mirror of is_english for Spanish sources (some of them also publish in English or Catalan)."""
    words = re.findall(r"[^\W\d_]+", text.lower())
    spanish = sum(w in _SPANISH for w in words)
    catalan = sum(w in _CATALAN for w in words)
    return spanish >= 2 and catalan < 2 and spanish > sum(w in _ENGLISH for w in words)


def in_language(text: str, lang: str | None) -> bool:
    return is_spanish(text) if lang == "es" else is_english(text)
