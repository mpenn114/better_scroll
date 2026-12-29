import json
from datetime import datetime, timedelta, timezone

import numpy as np
import pytest

from pipeline import __main__ as cli
from pipeline.about import classify_es, football_paper, tag
from pipeline.dedupe import buzz, cluster, title_tokens
from pipeline.embed import DIM, PCA_PATH, pack, project, unpack
from pipeline.merge import (FOOTBALL_PAPER_CAP, MAX_ITEMS, SPANISH_QUOTAS, balance_spanish, football_papers,
                            load_previous, retain, select)
from pipeline.parse import parse_crossref, parse_feed
from pipeline.text import canonical_url, clean, is_english, is_spanish, item_id, iso, truncate

NOW = datetime(2026, 12, 28, 12, tzinfo=timezone.utc)
CONFIG = cli.load_config()
SOURCES = {s["slug"]: s for s in CONFIG["sources"]}


def item(slug="bbc-football", title="Arsenal sign striker from Lyon", hours=1, emb=0, **kw):
    s = SOURCES[slug]
    url = kw.pop("url", f"https://example.org/{slug}/{abs(hash((title, hours)))}")
    v = np.zeros(DIM)
    v[emb] = 1
    return {"id": item_id(url), "url": url, "title": title, "summary": "x", "source": slug,
            "sourceName": s["name"], "topic": s["topic"], "kind": s["kind"],
            "publishedAt": iso(NOW - timedelta(hours=hours)), "emb": pack(v), "buzz": 0.0, "_buzz": 0.0, **kw}


def test_canonical_url():
    assert canonical_url("HTTPS://Www.BBC.co.uk/a?at_medium=RSS&utm_source=x&id=2#0") == "https://www.bbc.co.uk/a?id=2"
    for bad in ("javascript:alert(1)", "ftp://x/y", "", "/relative"):
        assert canonical_url(bad) is None
    assert item_id("https://arxiv.org/abs/2612.01234v2") == "arxiv:2612.01234"


def test_clean_and_truncate():
    assert clean("<p>A &amp; B</p><p>C <a href='x'>Continue reading...</a></p>") == "A & B C"
    assert clean("&lt;p&gt;Hi&lt;/p&gt;") == "Hi"
    assert clean("Body… Continue reading →") == "Body…"
    assert len(truncate("word " * 200)) <= 400


def test_parse_feed_filters_dates_and_links():
    def entry(title, link, date):
        d = f"<pubDate>{date}</pubDate>" if date else ""
        return f"<item><title>{title}</title><link>{link}</link>{d}<description>&lt;b&gt;s&lt;/b&gt;</description></item>"
    rss = "<rss version='2.0'><channel>" + "".join([
        entry("Good", "https://x.org/a?utm_source=r", "Mon, 28 Dec 2026 10:00:00 GMT"),
        entry("Old", "https://x.org/b", "Mon, 01 Dec 2026 10:00:00 GMT"),
        entry("Future", "https://x.org/c", "Mon, 04 Jan 2027 10:00:00 GMT"),
        entry("Undated", "https://x.org/d", None),
        entry("Bad link", "javascript:1", "Mon, 28 Dec 2026 10:00:00 GMT"),
    ]) + "</channel></rss>"
    n, out = parse_feed(rss.encode(), SOURCES["bbc-football"], CONFIG, NOW)
    assert n == 5
    assert [(i["title"], i["url"], i["summary"]) for i in out] == [("Good", "https://x.org/a", "s")]


def test_parse_arxiv_relevance():
    def entry(i, title):
        return (f"<entry><id>http://arxiv.org/abs/2612.0000{i}v1</id><title>{title}</title><summary>About it.</summary>"
                "<published>2026-12-24T00:00:00Z</published><author><name>A B</name></author></entry>")
    atom = "<feed xmlns='http://www.w3.org/2005/Atom'>" + entry(1, "Bayesian MCMC") + entry(2, "A theorem") + "</feed>"
    _, out = parse_feed(atom.encode(), SOURCES["arxiv-stat-me"], CONFIG, NOW)
    assert [i["id"] for i in out] == ["arxiv:2612.00001"]
    assert out[0]["authors"] == ["A B"]


def test_parse_crossref():
    data = {"message": {"items": [{"URL": "https://doi.org/10.1/x", "title": ["T"],
                                   "created": {"date-time": "2026-11-12T00:00:00Z"},
                                   "abstract": "<jats:p>Abstract text</jats:p>"}]}}
    _, out = parse_crossref(data, SOURCES["bayesian-analysis"], CONFIG, NOW)
    assert out[0]["summary"] == "text" and out[0]["publishedAt"] == "2026-11-12T00:00:00Z"
    assert retain(out, SOURCES, NOW) == out


def test_cluster_urls_titles_and_stories():
    a = item(title="Bedingham hits 182 as South Africa take command", slug="bbc-cricket")
    b = item(title="Bedingham 182 puts South Africa in command of Test", slug="guardian-cricket", hours=2)
    c = item(title="Leach called up by England", slug="espncricinfo", emb=1)
    dup = dict(c)
    out = cluster([a, b, c, dup], {k: s["weight"] for k, s in SOURCES.items()})
    assert len(out) == 2
    rep = next(i for i in out if i.get("alsoIn"))
    assert len(rep["alsoIn"]) == 1 and buzz(rep) > 0.4


def test_cluster_keeps_different_days_apart_and_previous_representative():
    a = item(title="World Rapid day 2 report from Istanbul", slug="chessbase")
    b = item(title="World Rapid day 3 report from Istanbul", slug="fide")
    assert len(cluster([a, b], {})) == 2
    old = item(title="Same headline about the budget statement", slug="sky-politics", _prev=True)
    new = item(title="Same headline about the budget statement", slug="bbc-politics", hours=2)
    [rep] = cluster([new, old], {"bbc-politics": 9})
    assert rep["id"] == old["id"]
    [again] = cluster([rep, new], {})  # an already clustered URL does not reappear
    assert again["id"] == old["id"] and len(again["alsoIn"]) == 1


def test_retention():
    keep = [item(hours=95), item("gelman", "blog", hours=20 * 24)]
    drop = [item(hours=97, title="t"), item("gelman", "old blog", hours=22 * 24), item(title="gone") | {"source": "removed"}]
    assert retain(keep + drop, SOURCES, NOW) == keep


def test_select_caps_and_floors():
    items = [item(s, f"{s} {n}", hours=n % 50) for s in SOURCES for n in range(40)]
    items = tag(items, SOURCES)
    out = select(items, SOURCES, NOW)
    topics = [i["topic"] for i in out]
    assert len(out) <= MAX_ITEMS
    assert topics.count("politics") <= 38
    assert topics.count("spanish") == 28
    assert max(sum(i["source"] == s for i in out) for s in SOURCES if SOURCES[s]["topic"] == "spanish") <= 8
    uk = sum(SOURCES[i["source"]].get("group") == "ukpol" for i in out)
    assert 17 <= uk <= 21
    assert all(topics.count(t) >= 15 for t in set(s["topic"] for s in SOURCES.values()))


def test_previous_missing_or_corrupt(tmp_path):
    assert load_previous(None, "v") == []
    assert load_previous(str(tmp_path / "no.json"), "v") == []
    p = tmp_path / "bad.json"
    for text in ("{oops", "[]", '{"items": 3}'):
        p.write_text(text)
        assert load_previous(str(p), "v") == []


def test_projection():
    with np.load(PCA_PATH) as z:
        y = project(np.random.default_rng(0).normal(size=(3, 384)), z["mean"], z["matrix"])
    assert y.shape == (3, DIM) and np.allclose(np.linalg.norm(y, axis=1), 1)
    assert np.dot(unpack(pack(y[0])), y[0]) > 0.99
    assert PCA_PATH.stat().st_size < 200_000


def test_feed_schema_and_embedding_reuse(tmp_path, monkeypatch):
    def fake(items):
        assert all(i.get("emb") for i in items if i["title"] == "kept")
        for i in items:
            i.setdefault("emb", pack(np.eye(DIM)[0]))
        return 0
    monkeypatch.setattr(cli, "add_embeddings", fake)
    old = item(title="kept")
    p = tmp_path / "prev.json"
    public = {k: v for k, v in old.items() if not k.startswith("_")}
    p.write_text(json.dumps({"embVersion": "v", "items": [public]}))
    new = item(title="kept")
    del new["emb"]
    feed = cli.build_feed([new], load_previous(str(p), "v"), CONFIG, NOW, "v")
    assert set(feed) == {"version", "generatedAt", "embVersion", "embDim", "items"}
    [it] = feed["items"]
    required = {"id", "url", "title", "summary", "source", "sourceName", "topic", "kind", "publishedAt", "buzz"}
    assert required <= set(it) <= set(cli.FIELDS)
    assert it["emb"] == old["emb"] and 0 <= it["buzz"] <= 1


def test_sources_config():
    assert len(SOURCES) == len(CONFIG["sources"])
    for s in CONFIG["sources"]:
        assert s["kind"] in ("news", "paper", "blog", "discussion")
        assert s["topic"] in ("football", "cricket", "chess", "ai", "tech", "stats", "ml", "politics", "spanish")
        assert (s.get("lang") == "es") == (s["topic"] == "spanish")


@pytest.mark.parametrize("status,code", [("ok", 0), ("FAIL", 1)])
def test_exit_code(tmp_path, monkeypatch, status, code):
    monkeypatch.setattr(cli, "fetch_all", lambda c, n: {"a": {"status": status, "entries": 1, "items": [], "seconds": 0}})
    assert cli.main(["--out", str(tmp_path / "f.json")]) == code


def test_paper_retention_uses_first_seen():
    old = item("arxiv-stat-me", hours=30 * 24, firstSeen=iso(NOW - timedelta(days=2)))
    gone = item("arxiv-stat-me", title="t", hours=40 * 24, firstSeen=iso(NOW - timedelta(days=22)))
    assert retain([old, gone], SOURCES, NOW) == [old]


def test_news_exclusions():
    def entry(title, link):
        return (f"<item><title>{title}</title><link>{link}</link>"
                "<pubDate>Mon, 28 Dec 2026 10:00:00 GMT</pubDate></item>")
    rss = "<rss version='2.0'><channel>" + "".join([
        entry("Must do better | Brief letters", "https://x.org/a"),
        entry("Boxing Day tests | Jess Harwood", "https://x.org/picture/b"),
        entry("Best odds for the Boxing Day Test", "https://x.org/c"),
        entry("Root makes century", "https://x.org/d"),
    ]) + "</channel></rss>"
    _, out = parse_feed(rss.encode(), SOURCES["guardian-cricket"], CONFIG, NOW)
    assert [i["title"] for i in out] == ["Root makes century"]


def test_same_outlet_follow_ups_merge():
    a = item("bbc-premier-league", "Should Arsenal's goal have been ruled out for handball?")
    b = item("bbc-premier-league", "Arsenal goal was handball - Frank", hours=2)
    c = item("bbc-premier-league", "Arsenal sign new goalkeeper", hours=3)
    assert len(cluster([a, b, c], {})) == 2


def test_story_stays_in_the_more_specific_topic():
    title = "Singapore charges Megaspeed over Nvidia chip exports"
    pol = item("bbc-news", title, url="https://example.org/a")
    tech = item("bbc-tech", title, url="https://example.org/a")
    other = item("guardian-world", title, hours=3)
    [rep] = cluster([pol, other, tech], {"bbc-news": 9})
    assert rep["topic"] == "tech"


def test_language_filter():
    assert not is_english("Qui assure l’assureur de dernier ressort ?")
    assert not is_english("配色事典配色事典")
    for ok in ("Survey Statistics: nonignorable MRP", "Fisher-Rao flows", "Le Pen and the future of the French right",
               "Rio de Janeiro hosts the summit"):
        assert is_english(ok)


def test_personal_blog_tags():
    def entry(title, tag):
        return (f"<item><title>{title}</title><link>https://x.org/{tag}</link><category>{tag}</category>"
                "<pubDate>Mon, 28 Dec 2026 10:00:00 GMT</pubDate></item>")
    rss = "<rss version='2.0'><channel>" + entry("off to India", "Travel") + entry("of dice", "Statistics") + "</channel></rss>"
    _, out = parse_feed(rss.encode(), SOURCES["xian"], CONFIG, NOW)
    assert [i["title"] for i in out] == ["of dice"]


def test_spanish_language_filter():
    assert is_spanish("Cómo el cine se ha convertido en un campo de batalla ideológico para los gobiernos")
    assert not is_spanish("What we know and don't know about the origins of autism")
    assert not is_spanish("Com el cinema s'ha convertit en un camp de batalla")


def test_spanish_source_parsing():
    def entry(title, link):
        return (f"<item><title>{title}</title><link>{link}</link>"
                "<pubDate>Mon, 28 Dec 2026 10:00:00 GMT</pubDate></item>")
    rss = "<rss version='2.0'><channel>" + "".join([
        entry("La historia de la ciencia en España", "https://x.org/a"),
        entry("The history of science in the north", "https://x.org/b"),
        entry("El ataque de la flota, en directo", "https://x.org/c"),
        entry("La guerra de los drones en el mar", "https://x.org/live/d"),
        entry("El asesino de la calle del mar", "https://x.org/e"),
    ]) + "</channel></rss>"
    _, out = parse_feed(rss.encode(), SOURCES["bbc-mundo"], CONFIG, NOW)
    assert [(i["title"], i["topic"], i["lang"]) for i in out] == [("La historia de la ciencia en España", "spanish", "es")]
    assert retain(out, SOURCES, NOW) == out


def test_spanish_never_merges_with_english():
    a = item("bbc-tech", "Claude Gemini DeepMind AlphaFold")
    b = item("xataka-ia", "Claude Gemini DeepMind AlphaFold", hours=2, lang="es")
    assert len(cluster([a, b], {})) == 2


def test_spanish_titles_keep_accents():
    assert title_tokens("Análisis de la sequía en España", "es") == {"análisis", "sequía", "españa"}


def test_spanish_classification():
    def about(title, summary="", slug="conversation-es"):
        return classify_es({"title": title, "summary": summary}, SOURCES[slug])
    assert about("El ajedrez y la mente") == "chess"
    assert about("La IA que aprende sola") == "ai"
    assert about("Un teorema de hace un siglo") == "stats"
    assert about("El Gobierno aprueba los presupuestos") == "politics"
    assert about("¿Juguetes tóxicos? Lo que debemos saber") is None
    assert about("Las tortugas colonizan las playas", "Según las estadísticas, hay más.") is None  # a passing mention
    assert about("Los arqueólogos y un mapa", "Una historia de Granada.") is None
    assert about("El Gobierno de Cuba", slug="sinc-noticias") is None  # not a subject taken from that source
    assert about("Cualquier cosa", slug="chessbase-es") == "chess"


def test_tag_drops_off_interest_spanish():
    keep = item("conversation-es", "La inteligencia artificial en el aula")
    drop = item("conversation-es", "La compositora del concierto")
    assert [i["about"] for i in tag([keep, drop], SOURCES)] == ["ai"]


def test_football_paper_detection():
    analytic = "We model match outcomes with a Bayesian rating of each team and forecast goals from data."
    assert football_paper("Expected goals in soccer: a spatial model", analytic, "stat.AP")
    assert football_paper("Rating teams", "In football, " + analytic + " We use five football leagues and soccer data.")
    assert not football_paper("Rating teams", analytic + " Football is one example.")  # in passing
    for title in ("A model of American football plays", "NFL draft value with a statistical model",
                  "Robot soccer with reinforcement learning", "Valuing actions in handball"):
        assert not football_paper(title, analytic + " soccer football soccer players", "stat.AP")
    assert not football_paper("Soccer commentary generation", analytic, "cs.CV")


def paper(n, days, slug="arxiv-stat-ap"):
    url = f"https://arxiv.org/abs/26{n:02d}.00001"
    return item(slug, f"Soccer model number{n} of season{n}", hours=days * 24, url=url, about="football",
                firstSeen=iso(NOW - timedelta(days=days)))


def test_football_papers_are_kept_longer_and_survive_runs(tmp_path, monkeypatch):
    monkeypatch.setattr(cli, "add_embeddings", lambda items: 0)
    old = item("arxiv-football", "Bayesian rating of soccer teams", hours=150 * 24, url="https://arxiv.org/abs/2608.00001",
               summary="We forecast match goals with a model of each team and data.")
    gone = item("arxiv-football", "Forecasting soccer matches", hours=181 * 24, summary=old["summary"])
    new = [dict(old), gone]
    previous: list = []
    for day in range(3):
        feed = cli.build_feed(new, previous, CONFIG, NOW + timedelta(days=day), "v")
        [it] = feed["items"]
        assert (it["about"], it["firstSeen"]) == ("football", old["publishedAt"])  # never looks new
        p = tmp_path / "f.json"
        p.write_text(json.dumps(feed))
        previous, new = load_previous(str(p), "v"), []


def test_football_pool_is_capped_and_prefers_preprints():
    papers = [paper(n, n * 3) for n in range(60)]
    journal = paper(1, 1, "jqas") | {"url": "https://doi.org/10.1/x", "id": "x"}
    out = football_papers(papers + [journal])
    assert len(out) == FOOTBALL_PAPER_CAP and journal not in out
    assert all(p in select(papers, SOURCES, NOW) for p in papers[:FOOTBALL_PAPER_CAP])


def spanish(slug, about, n, title=None):
    return item(slug, title or f"{slug} {about} {n}", about=about, hours=n + 1)


def test_spanish_balance():
    ranked = [spanish(s, a, n) for s, a in (("relevo", "football"), ("panenka", "football"), ("xataka-ia", "ai"),
                                            ("hipertextual-ia", "ai"), ("gaussianos", "stats"),
                                            ("cultura-cientifica-mates", "stats"), ("chessbase-es", "chess"))
              for n in range(10)]
    ranked += [spanish("dw-es", "politics", n, f"Ataque a Cuba, parte {n}") for n in range(5)]
    ranked += [spanish("bbc-mundo", "politics", n, f"Elecciones en Francia {n}") for n in range(5)]
    out = balance_spanish(ranked, SOURCES)
    count = {a: sum(i["about"] == a for i in out) for a in SPANISH_QUOTAS}
    assert len(out) == 28
    assert count["politics"] == 2  # one place per story
    assert count["football"] >= 8 and count["chess"] >= 3 and count["stats"] >= 5
    assert {i["source"] for i in out if i["about"] == "football"} == {"relevo", "panenka"}
