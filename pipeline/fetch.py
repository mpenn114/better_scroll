"""Network fetching. One failing source never fails the run."""
import json
import logging
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from urllib.parse import urlencode

import httpx

from .parse import parse_crossref, parse_feed

USER_AGENT = "better-scroll-feed/1.0"
ARXIV_API = "https://export.arxiv.org/api/query?"
ARXIV_DELAY = 3.0
log = logging.getLogger("pipeline")
logging.getLogger("httpx").setLevel(logging.WARNING)


def _get(client: httpx.Client, url: str, attempts: int, backoff: float) -> bytes:
    for i in range(attempts):
        try:
            r = client.get(url)
            r.raise_for_status()
            return r.content
        except (httpx.TransportError, httpx.HTTPStatusError) as e:
            status = getattr(getattr(e, "response", None), "status_code", None)
            if i == attempts - 1 or (status and status < 500 and status != 429):
                raise
            time.sleep(backoff * (i + 1))
    raise AssertionError("unreachable")


def _one(client, src, config, now):
    start = time.monotonic()
    try:
        if src.get("type") == "arxiv":
            url = ARXIV_API + urlencode({"search_query": src["url"], "sortBy": "submittedDate",
                                         "sortOrder": "descending", "max_results": 250})
            for attempt in range(3):  # the API intermittently answers with an empty page
                n, items = parse_feed(_get(client, url, 4, 15), src, config, now)
                if n:
                    break
                time.sleep(ARXIV_DELAY * (attempt + 2))
        else:
            body = _get(client, src["url"], 4, 5)
            if src.get("type") == "crossref":
                n, items = parse_crossref(json.loads(body), src, config, now)
            else:
                n, items = parse_feed(body, src, config, now)
        status = "ok" if n else "EMPTY"
    except Exception as e:  # noqa: BLE001 - deliberately isolate every source
        n, items, status = 0, [], f"FAIL {type(e).__name__}: {str(e)[:80]}"
    return src["slug"], {"status": status, "entries": n, "items": items, "seconds": time.monotonic() - start}


def fetch_all(config: dict, now: datetime) -> dict[str, dict]:
    sources = config["sources"]
    arxiv = [s for s in sources if s.get("type") == "arxiv"]
    others = [s for s in sources if s.get("type") != "arxiv"]
    with httpx.Client(headers={"User-Agent": USER_AGENT}, follow_redirects=True, timeout=30) as client:
        def arxiv_serial():
            out = []
            for i, s in enumerate(arxiv):
                if i:
                    time.sleep(ARXIV_DELAY)
                out.append(_one(client, s, config, now))
            return out

        with ThreadPoolExecutor(max_workers=12) as pool:
            slow = pool.submit(arxiv_serial)
            results = dict(pool.map(lambda s: _one(client, s, config, now), others))
            results.update(slow.result())
    return {s["slug"]: results[s["slug"]] for s in sources}
