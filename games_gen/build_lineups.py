"""One-off builder for data/lineups.json.gz (the Team Sheet bank). Never run by the daily job.

    python -m games_gen.build_lineups --cache DIR

Downloads into DIR (keep it outside the repo) and reuses what is already there:
  * transfermarkt-datasets (CC0): club matches from 2013/14 - line-ups, subs, scores;
  * Wikipedia (CC BY-SA 4.0): finals and England/knockout tournament line-ups, and
    every player's senior career and national team from the article infobox;
  * Wikidata (CC0): Transfermarkt id -> article, and name aliases.
A puzzle is dropped whenever any of its players or facts fails a check.
"""
import argparse
import collections
import csv
import gzip
import json
import random
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

TM = "https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data"
WP = "https://en.wikipedia.org/w/api.php"
WDQS = "https://query.wikidata.org/sparql"
UA = {"User-Agent": "lineup-bank-builder/1.0 (offline football quiz build)"}
OUT = Path(__file__).parent / "data" / "lineups.json.gz"
TABLES = ["games", "game_lineups", "game_events", "players", "appearances"]

# Transfermarkt club name -> (display name, Wikipedia infobox club article)
CLUBS = {
    "Arsenal FC": ("Arsenal", "Arsenal"), "Chelsea FC": ("Chelsea", "Chelsea"),
    "Liverpool FC": ("Liverpool", "Liverpool"), "Manchester City": ("Manchester City", "Manchester City"),
    "Manchester United": ("Manchester United", "Manchester United"),
    "Tottenham Hotspur": ("Tottenham Hotspur", "Tottenham Hotspur"),
    "Leicester City": ("Leicester City", "Leicester City"), "Everton FC": ("Everton", "Everton"),
    "Newcastle United": ("Newcastle United", "Newcastle United"),
    "West Ham United": ("West Ham United", "West Ham United"), "Aston Villa": ("Aston Villa", "Aston Villa"),
    "Real Madrid": ("Real Madrid", "Real Madrid"), "FC Barcelona": ("Barcelona", "Barcelona"),
    "Atlético de Madrid": ("Atlético Madrid", "Atlético Madrid"),
    "Bayern Munich": ("Bayern Munich", "Bayern Munich"),
    "Borussia Dortmund": ("Borussia Dortmund", "Borussia Dortmund"),
    "Paris Saint-Germain": ("Paris Saint-Germain", "Paris Saint-Germain"),
    "Juventus FC": ("Juventus", "Juventus"), "Inter Milan": ("Inter Milan", "Inter Milan"),
    "AC Milan": ("AC Milan", "AC Milan"), "SSC Napoli": ("Napoli", "Napoli"),
}
BIG6 = ["Arsenal FC", "Chelsea FC", "Liverpool FC", "Manchester City", "Manchester United", "Tottenham Hotspur"]
OTHERS = ["Leicester City", "Everton FC", "Newcastle United", "West Ham United", "Aston Villa"]
NATIONS = ["England", "Brazil", "Argentina", "France", "Germany", "Spain", "Italy", "Portugal", "Netherlands",
           "Belgium", "Croatia", "Uruguay", "Wales", "Denmark"]
FIFA = dict(ENG="England", BRA="Brazil", ARG="Argentina", FRA="France", GER="Germany", ESP="Spain", ITA="Italy",
            POR="Portugal", NED="Netherlands", BEL="Belgium", CRO="Croatia", URU="Uruguay", WAL="Wales",
            DEN="Denmark")


# ---------------------------------------------------------------- fetching
def fetch(url, data=None, headers=UA):
    for attempt in range(8):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers), timeout=120) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504):
                raise
            time.sleep(int(e.headers.get("Retry-After") or 0) or 10 * (attempt + 1))
        except (urllib.error.URLError, TimeoutError):
            time.sleep(5)
    raise RuntimeError("gave up on " + url)


class Store:
    def __init__(self, path):
        self.path = path
        self.d = json.loads(path.read_text()) if path.exists() else {}

    def save(self):
        self.path.write_text(json.dumps(self.d))


def wiki_pages(store, titles, lead_only=False):
    """{requested title: (resolved title, wikitext)}; missing pages -> None."""
    todo = sorted({t for t in titles if t not in store.d})
    size = 50 if lead_only else 8
    for i in range(0, len(todo), size):
        batch = todo[i:i + size]
        pending, params = set(batch), {
            "action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main",
            "titles": "|".join(batch), "redirects": 1, "format": "json", "formatversion": 2}
        if lead_only:
            params["rvsection"] = 0
        texts, alias, cont = {}, {}, {}
        while True:
            res = json.loads(fetch(WP, urllib.parse.urlencode({**params, **cont}).encode()))
            q = res.get("query", {})
            for m in q.get("normalized", []) + q.get("redirects", []):
                alias[m["from"]] = m["to"]
            for p in q.get("pages", []):
                if "revisions" in p:
                    texts[p["title"]] = p["revisions"][0]["slots"]["main"]["content"]
            if "continue" not in res:
                break
            cont = res["continue"]
            time.sleep(1)
        for t in pending:
            u = t
            while u in alias and alias[u] != u:
                u = alias.pop(u) if alias[u] == t else alias[u]
            store.d[t] = [u, texts[u]] if u in texts else None
        store.save()
        print(f"  wikipedia {min(i + size, len(todo))}/{len(todo)}", flush=True)
        time.sleep(1.5)
    return {t: store.d[t] for t in titles}


def sparql(query):
    body = urllib.parse.urlencode({"query": query, "format": "json"}).encode()
    return json.loads(fetch(WDQS, body))["results"]["bindings"]


def wikidata(store, ids=(), titles=()):
    """Entries keyed 'tm:<id>' or 'wp:<title>' -> {title, aliases}."""
    for prefix, values in (("tm", ids), ("wp", titles)):
        todo = sorted({v for v in values if f"{prefix}:{v}" not in store.d})
        for i in range(0, len(todo), 150):
            batch = todo[i:i + 150]
            if prefix == "tm":
                vals = " ".join(f'"{v}"' for v in batch)
                bind = (f"VALUES ?key {{{vals}}} ?p wdt:P2446 ?key. ?a schema:about ?p; "
                        "schema:isPartOf <https://en.wikipedia.org/>; schema:name ?title.")
            else:
                vals = " ".join(json.dumps(v, ensure_ascii=False) + "@en" for v in batch)
                bind = (f"VALUES ?key {{{vals}}} ?a schema:name ?key; schema:isPartOf <https://en.wikipedia.org/>; "
                        "schema:about ?p. BIND(?key AS ?title)")
            rows = sparql(f"""SELECT ?key ?title (GROUP_CONCAT(DISTINCT ?al; separator="|") AS ?aliases) WHERE {{
                {bind} OPTIONAL {{ ?p skos:altLabel ?al. FILTER(LANG(?al)="en") }} }} GROUP BY ?key ?title""")
            found = {r["key"]["value"]: {"title": r["title"]["value"],
                                          "aliases": r["aliases"]["value"].split("|")} for r in rows}
            for v in batch:
                store.d[f"{prefix}:{v}"] = found.get(v)
            store.save()
            print(f"  wikidata {prefix} {min(i + 150, len(todo))}/{len(todo)}", flush=True)
            time.sleep(1)


# ---------------------------------------------------------------- wikitext
def clean(s):
    s = re.sub(r"<!--.*?-->", "", s, flags=re.S)
    s = re.sub(r"<ref[^>]*/>", "", s)
    return re.sub(r"<ref[^>]*>.*?</ref>", "", s, flags=re.S)


def template_params(text, start):
    """Parameters of the template opening at text[start:] == '{{'."""
    depth, i, parts, last = 0, start, [], start + 2
    while i < len(text):
        two = text[i:i + 2]
        if two in ("{{", "[["):
            depth += 1
            i += 2
            continue
        if two in ("}}", "]]"):
            depth -= 1
            if depth == 0:
                parts.append(text[last:i])
                break
            i += 2
            continue
        if text[i] == "|" and depth == 1:
            parts.append(text[last:i])
            last = i + 1
        i += 1
    out = {}
    for p in parts[1:]:
        if "=" in p:
            k, v = p.split("=", 1)
            out[k.strip().lower()] = v.strip()
    return out


def plain(s):
    s = re.sub(r"\{\{ill\|[^{}]*?lt=([^|{}]+)[^{}]*\}\}", r"\1", s)
    s = re.sub(r"\{\{ill\|([^|{}]+)[^{}]*\}\}", r"\1", s)
    s = re.sub(r"\{\{(?:nowrap|small|nobr)\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}", r"\1", s, flags=re.I)
    s = re.sub(r"\{\{[^{}]*\}\}", "", s)
    s = re.sub(r"\[\[(?:[^\[\]|]*\|)?([^\[\]]*)\]\]", r"\1", s)
    s = re.sub(r"<br\s*/?>", " ", s)
    s = re.sub(r"<[^>]+>|'{2,}", "", s).replace("&nbsp;", " ")
    return " ".join(s.split())


def link_target(s):
    m = re.search(r"\[\[([^\]|#]+)", s)
    return m.group(1).strip() if m else plain(s)


def club_key(name):
    n = fold(re.sub(r"\(.*?\)", "", name))
    n = re.sub(r"\b(fc|afc|cf|f c|a f c|ssc|club|de|futbol)\b", " ", n)
    n = n.replace("internazionale milano", "inter milan").replace("inter milano", "inter milan")
    n = n.replace("juventus turin", "juventus").replace("associazione calcio milan", "ac milan")
    return " ".join(n.split())


RESERVE = re.compile(r"(\bB$|\bC$|\bII\b|\bIII\b|Reserve|Under[- ]?\d\d|\bU-?\d\d\b|Castilla|Atlètic$|"
                     r"^Jong |Academy|Youth|Primavera|Amateur|\bB team|Bilbao Athletic|Sevilla Atlético|"
                     r"Mestalla|Fabril|Promesas|Next Gen|Deportivo Aragón|Betis Deportivo|Celta Fortuna|Milan Futuro)", re.I)


def parse_player(wikitext):
    """(career, [(team, from, to)], infobox name) or None."""
    text = clean(wikitext)
    m = re.search(r"\{\{\s*Infobox (?:football|soccer) (?:biography|player)", text, re.I)
    if not m:
        return None
    p = template_params(text, m.start())
    career = []
    for i in range(1, 40):
        club_raw, years = p.get(f"clubs{i}", ""), plain(p.get(f"years{i}", ""))
        name = plain(club_raw)
        if not club_raw.strip():
            continue  # blank placeholder row
        ym = re.match(r"^(?:c\.\s*)?(\d{4})\s*(?:([–—-])\s*(\d{2,4})?)?$", years)
        if not name or not ym:
            return None
        start, dash, end = ym.groups()
        if end and len(end) == 2:
            end = start[:2] + end
        loan = "loan" in name.lower() or "→" in club_raw
        name = re.sub(r"\(\s*(?:on )?loan\s*\)|→", "", name, flags=re.I).strip()
        target = link_target(club_raw.replace("→", ""))
        if RESERVE.search(name) or RESERVE.search(target):
            continue
        entry = {"club": name + (" (loan)" if loan else ""), "from": start}
        if end or not dash:
            entry["to"] = end or start
        career.append((entry, target))
    nats, youth = [], []
    for i in range(1, 15):
        team_raw, years = p.get(f"nationalteam{i}") or p.get(f"national_team{i}", ""), plain(
            p.get(f"nationalyears{i}") or p.get(f"national_years{i}", ""))
        if not team_raw:
            continue
        target, label = link_target(team_raw), plain(team_raw)
        age = re.match(r"^(.*?)[ -](?:under[- ]?|U-?)\d\d\b", label, re.I)
        if age:
            youth.append(age.group(1))
        if re.search(r"under|U-?\d\d|olympic|futsal|beach|\bB\b|league|XI|Catalonia|Basque|Galicia|Andalusia",
                     target + " " + label, re.I):
            continue
        ys = re.findall(r"\d{4}", years)
        if not ys:
            continue
        ongoing = bool(re.search(r"[–—-]\s*$", years))
        nats.append((label, int(ys[0]), 9999 if ongoing else int(ys[-1])))
    if not career:
        return None
    return career, nats, plain(p.get("name", "")), youth


# ---------------------------------------------------------------- names
def fold(s):
    s = s.lower().translate(str.maketrans({"ø": "o", "ł": "l", "đ": "d", "ð": "d", "ß": "ss", "æ": "ae",
                                           "œ": "oe", "ı": "i", "þ": "th"}))
    s = "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c))
    s = re.sub(r"['’`.]", "", s)
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


PARTICLES = {"van", "von", "de", "der", "den", "da", "di", "dos", "del", "le", "la", "el", "al", "mac", "ter", "das"}


def accept_list(display, extra, aliases, nationality):
    out = []

    def add(x):
        x = fold(x)
        if len(x) >= 2 and x not in PARTICLES and x not in out and x not in ("junior", "jr"):
            out.append(x)

    add(display)
    words = display.split()
    core = words[:-1] if len(words) > 1 and fold(words[-1]) in ("junior", "jr") else words
    if len(core) > 1:
        add(core[-1])
        for i, w in enumerate(core[1:], 1):
            if fold(w) in PARTICLES:
                add(" ".join(core[i:]))
                break
        for part in core[-1].split("-"):
            if "-" in core[-1] and len(part) > 3:
                add(part)
        if nationality in ("South Korea", "Korea Republic", "China"):
            add(core[0])
    for e in extra:
        if e:
            add(e)
    for a in aliases:
        if a and len(a.split()) <= 3 and re.fullmatch(r"[a-z0-9 ]{3,24}", fold(a) or ""):
            add(a)
    return out[:12]


# ---------------------------------------------------------------- formations
def layout(players, formation=None):
    """players: 11 starters as (role, depth, lateral, obj). Sets x/y, returns (ordered, formation)."""
    keeper = [p for p in players if p[0] == "GK"]
    field = sorted((p for p in players if p[0] != "GK"), key=lambda p: (p[1], p[2]))
    digits = [int(d) for d in re.findall(r"\d", formation or "")]
    if sum(digits) != 10:
        # one midfield bank; wingers are forwards unless there is a No. 10 line with them
        has_am = any(p[0] == "MF" and int(p[1]) == 4 for p in field)
        counts = collections.Counter(3 if int(p[1]) == 2 else 5 if int(p[1]) == 4 and not has_am else int(p[1])
                                     for p in field)
        digits = [counts[k] for k in sorted(counts)]
    keeper[0][3].update(x=0.5, y=0.05)
    ordered, i = [keeper[0][3]], 0
    for line, k in enumerate(digits):
        y = 0.24 + 0.66 * line / max(1, len(digits) - 1)
        for j, p in enumerate(sorted(field[i:i + k], key=lambda p: p[2])):
            p[3].update(x=round((j + 0.5) / k, 3), y=round(y, 3))
            ordered.append(p[3])
        i += k
    return ordered, "-".join(map(str, digits))


def lateral(label):
    return 0 if label.startswith("L") else 2 if label.startswith("R") else 1


TM_POS = {"Goalkeeper": ("GK", 0), "Centre-Back": ("DF", 1), "Sweeper": ("DF", 1), "Left-Back": ("DF", 1.1),
          "Right-Back": ("DF", 1.1), "Defender": ("DF", 1), "Defensive Midfield": ("MF", 2),
          "Central Midfield": ("MF", 3), "Left Midfield": ("MF", 3.2), "Right Midfield": ("MF", 3.2),
          "Midfield": ("MF", 3), "midfield": ("MF", 3), "Attacking Midfield": ("MF", 4), "Left Winger": ("FW", 4.2),
          "Right Winger": ("FW", 4.2), "Second Striker": ("FW", 4.5), "Centre-Forward": ("FW", 5),
          "Attack": ("FW", 5)}
WP_POS = {"GK": ("GK", 0), "RB": ("DF", 1), "CB": ("DF", 1), "LB": ("DF", 1), "SW": ("DF", 1), "DF": ("DF", 1),
          "RWB": ("DF", 2), "LWB": ("DF", 2), "DM": ("MF", 2), "CM": ("MF", 3), "RM": ("MF", 3), "LM": ("MF", 3),
          "MF": ("MF", 3), "AM": ("MF", 4), "RW": ("FW", 4), "LW": ("FW", 4), "SS": ("FW", 4), "CF": ("FW", 5),
          "ST": ("FW", 5), "FW": ("FW", 5), "RF": ("FW", 5), "LF": ("FW", 5), "RCB": ("DF", 1), "LCB": ("DF", 1),
          "RCM": ("MF", 3), "LCM": ("MF", 3), "CDM": ("MF", 2), "CAM": ("MF", 4), "RDM": ("MF", 2),
          "LDM": ("MF", 2)}


def season_of(date):
    y, m = int(date[:4]), int(date[5:7])
    a = y if m >= 7 else y - 1
    return f"{a}/{(a + 1) % 100:02d}"


# ---------------------------------------------------------------- transfermarkt
def rows(cache, table):
    with gzip.open(cache / f"{table}.csv.gz", "rt") as f:
        yield from csv.DictReader(f)


def tm_candidates(cache):
    """Internally consistent high-profile (match, side) pairs from Transfermarkt."""
    wanted = {}
    for g in rows(cache, "games"):
        h, a, c, rnd = g["home_club_name"], g["away_club_name"], g["competition_id"], g["round"]
        late = rnd in ("Final", "Quarter-Finals") or rnd.startswith(("Semi", "Quarter"))
        ko = late or "last 16" in rnd.lower() or "intermediate" in rnd
        both = [x for x in (h, a) if x in CLUBS]
        big = [x for x in (h, a) if x in BIG6]
        clasico = {h, a} <= {"Real Madrid", "FC Barcelona", "Atlético de Madrid"} and h in CLUBS and a in CLUBS
        sides, tier = [], 0
        if c == "CL" and ko and both:
            sides, tier = big or both, 3 if late else 2
        elif c == "CL" and big and len(both) == 2:
            sides, tier = big, 1
        elif c == "GB1" and big and len(both) == 2:
            sides, tier = big, 2 if len(big) == 2 else 1
            if "Leicester City" in (h, a) and g["season"] == "2015":
                sides = ["Leicester City"]
        elif c in ("FAC", "CGB") and late and big and (c == "FAC" or rnd != "Quarter-Finals"):
            sides, tier = big, 3 if rnd == "Final" else 2
        elif c == "EL" and late and big:
            sides, tier = big, 2
        elif c in ("ES1", "CDR", "SUC") and clasico:
            sides, tier = both, 2
        elif c == "IT1" and {h, a} <= {"Juventus FC", "Inter Milan", "AC Milan", "SSC Napoli"}:
            sides, tier = both, 0
        if not sides:
            continue
        r = random.Random("side" + g["game_id"])
        side = r.choice(sides)
        wanted[g["game_id"]] = (g, "home" if side == h else "away", tier)
        if rnd == "Final" and len(sides) == 2:
            wanted[g["game_id"] + "b"] = (g, "away" if side == h else "home", tier)
    ids = {g["game_id"] for g, _, _ in wanted.values()}
    lineups, events, mins = (collections.defaultdict(list) for _ in range(3))
    for x in rows(cache, "game_lineups"):
        if x["game_id"] in ids:
            lineups[x["game_id"]].append(x)
    for x in rows(cache, "game_events"):
        if x["game_id"] in ids:
            events[x["game_id"]].append(x)
    for x in rows(cache, "appearances"):
        if x["game_id"] in ids:
            mins[x["game_id"]].append(x)
    players = {p["player_id"]: p for p in rows(cache, "players")}
    out, why = [], collections.Counter()
    for key, (g, side, tier) in wanted.items():
        gid, club = g["game_id"], g[f"{side}_club_id"]
        ev = events[gid]
        mine = [x for x in lineups[gid] if x["club_id"] == club]
        starters = [x for x in mine if x["type"] == "starting_lineup"]
        subs_ev = sorted((e for e in ev if e["type"] == "Substitutions" and e["club_id"] == club),
                         key=lambda e: int(e["minute"]))
        bench = {x["player_id"]: x for x in mine if x["type"] == "substitutes"}
        ins = [(e["player_in_id"], int(e["minute"])) for e in subs_ev]
        played = {a["player_id"] for a in mins[gid] if a["player_club_id"] == club}
        ids11 = {x["player_id"] for x in starters}
        if (len(starters) != 11 or sum(x["position"] == "Goalkeeper" for x in starters) != 1
                or any(x["position"] not in TM_POS for x in starters)):
            why["starters"] += 1
            continue
        if (len({i for i, _ in ins}) != len(ins) or any(i not in bench or m < 1 for i, m in ins)
                or ids11 | {i for i, _ in ins} != played):
            why["subs disagree with appearances"] += 1
            continue
        goals = collections.Counter(e["club_id"] for e in ev if e["type"] == "Goals")
        shoot = [e for e in ev if e["type"] == "Shootout"]
        h, a = goals[g["home_club_id"]], goals[g["away_club_id"]]
        total = int(g["home_club_goals"]), int(g["away_club_goals"])
        aet = any(int(x["minutes_played"]) >= 118 for x in mins[gid])
        if shoot:
            pens = total[0] - h, total[1] - a
            if min(pens) < 0 or pens[0] == pens[1]:
                why["shootout score"] += 1
                continue
            score = f"{h}-{a} ({'aet, ' if aet else ''}{pens[0]}-{pens[1]} pens)"
        elif (h, a) != total:
            why["score disagrees with goals"] += 1
            continue
        else:
            score = f"{h}-{a}{' (aet)' if aet else ''}"
        squad = [(x, None) for x in starters] + [(bench[i], m) for i, m in ins]
        if any(x["player_id"] not in players for x, _ in squad):
            why["unknown player"] += 1
            continue
        value = sorted(int(players[x["player_id"]]["highest_market_value_in_eur"] or 0) for x in starters)
        fame = value[3] / 1e6  # 8 of the 11 are at least this valuable
        if fame < 12:
            why["not famous enough"] += 1
            continue
        stage = re.sub(r"(\d+)\. Matchday", r"Matchday \1", g["round"])
        stage = stage[0].upper() + stage[1:]
        comp = {"CL": "Champions League", "EL": "Europa League", "GB1": "Premier League", "FAC": "FA Cup",
                "CGB": "League Cup", "ES1": "La Liga", "CDR": "Copa del Rey", "SUC": "Supercopa de España",
                "IT1": "Serie A"}[g["competition_id"]]
        out.append({
            "meta": {"matchId": f"tm-{gid}-{side}", "competition": comp, "stage": stage,
                     "season": season_of(g["date"]), "date": g["date"], "venue": g["stadium"],
                     "home": CLUBS.get(g["home_club_name"], (g["home_club_name"],))[0],
                     "away": CLUBS.get(g["away_club_name"], (g["away_club_name"],))[0],
                     "score": score, "side": side},
            "formation": g[f"{side}_club_formation"], "club": CLUBS[g[f"{side}_club_name"]][1], "nation": None,
            "rank": tier * 100 + fame + random.Random(gid).random() * 60,
            "squad": [{"tm": x["player_id"], "tmName": x["player_name"], "min": m, "pos": TM_POS.get(
                x["position"], ("MF", 3)), "lat": lateral(x["position"]),
                "shirt": int(x["number"]) if x["number"].isdigit() else None,
                "citizen": players[x["player_id"]]["country_of_citizenship"]} for x, m in squad]})
    print("transfermarkt candidates", len(out), dict(why))
    return out


# ---------------------------------------------------------------- wikipedia matches
def wp_match_titles():
    t = []
    for y in range(2011, 2027):
        t += [f"{y} FA Cup final", f"{y} {'Football League' if y <= 2016 else 'EFL'} Cup final",
              f"{y} UEFA Champions League final", f"{y} UEFA Europa League final"]
    for y in (2012, 2016, 2020, 2024):
        t += [f"UEFA Euro {y} knockout stage", f"UEFA Euro {y} final"]
    for y in (2014, 2018, 2022, 2026):
        t += [f"{y} FIFA World Cup knockout stage", f"{y} FIFA World Cup final"]
    t += ["UEFA Euro 2012 Group D", "UEFA Euro 2016 Group B", "UEFA Euro 2020 Group D", "UEFA Euro 2024 Group C",
          "2014 FIFA World Cup Group D", "2018 FIFA World Cup Group G", "2022 FIFA World Cup Group B",
          "2026 FIFA World Cup Group L"]
    return t


ROW = re.compile(r"^\|\s*(?:align=\"?\w+\"?\s*\|\s*)?([A-Z]{2,4})\s*"
                 r"\|\|\s*(?:''')?\s*(\d+)\s*(?:''')?\s*\|\|(.*)$")


def parse_tables(chunk):
    """Line-up tables in order: [[(pos, shirt, title, subon minute or None, is_bench)]]."""
    tables, cur, bench = [], None, False
    for line in chunk.split("\n"):
        line = line.strip()
        if re.search(r"Substitut(es|ions?):", line):
            bench = True
            continue
        if line.startswith("|}"):
            if cur:
                tables.append(cur)
            cur, bench = None, False
            continue
        m = ROW.match(line)
        if not m:
            continue
        pos, shirt, rest = m.groups()
        name_cell = re.sub(r"\{\{(?:flag(?:icon)?|fbicon)[^{}]*\}\}", "", re.split(r"\|\|", rest)[0])
        link = re.search(r"\[\[([^\]|#]+)", name_cell)
        on = re.search(r"\{\{\s*sub ?on\s*\|\s*(\d+)", rest, re.I)
        if cur is None:
            cur = []
        cur.append((pos, int(shirt), link.group(1).strip() if link else None, int(on.group(1)) if on else None, bench))
    return tables


def team_name(raw):
    m = re.search(r"\{\{\s*(?:#invoke:flag\s*\|\s*)?fb(?:-rt|-big)?\s*\|\s*([A-Z]{3})", raw)
    if m:
        return FIFA.get(m.group(1), m.group(1)), True
    target = link_target(raw)
    national = "national" in target.lower()
    name = plain(raw) or re.sub(r" national.*", "", target)
    return name, national


def wp_candidates(store):
    out, seen, why = [], set(), collections.Counter()
    for title, page in wiki_pages(store, wp_match_titles()).items():
        if not page:
            continue
        text = clean(page[1])
        starts = [m.start() for m in re.finditer(r"\{\{\s*(?:#invoke:\s*)?[Ff]ootball ?box\b", text)]
        for n, start in enumerate(starts):
            box = template_params(text, start)
            tables = parse_tables(text[start:starts[n + 1] if n + 1 < len(starts) else len(text)])
            if len(tables) < 2 or not {"team1", "team2", "score", "date"} <= set(box):
                continue
            d = re.search(r"[Ss]tart date\s*\|(?:df=y(?:es)?\|)?\s*(\d{4})\|(\d\d?)\|(\d\d?)", box["date"])
            if d:
                date = "%04d-%02d-%02d" % tuple(map(int, d.groups()))
            else:
                try:
                    date = time.strftime("%Y-%m-%d", time.strptime(plain(box["date"]), "%d %B %Y"))
                except ValueError:
                    why["date"] += 1
                    continue
            sc = re.findall(r"(\d+)\s*[–-]\s*(\d+)", plain(box["score"]) or box["score"])
            if not sc or not "2011-01-01" <= date <= "2026-12-01":
                why["score/date"] += 1
                continue
            score = "%s-%s" % sc[-1]
            extra = ["aet"] if box.get("aet", "").lower().startswith("y") else []
            pens = re.search(r"(\d+)\s*[–-]\s*(\d+)", box.get("penaltyscore", ""))
            if pens:
                extra.append("%s-%s pens" % pens.groups())
            if extra:
                score += f" ({', '.join(extra)})"
            (home, nat1), (away, nat2) = team_name(box["team1"]), team_name(box["team2"])
            national = nat1 or nat2 or any(k in title for k in ("World Cup", "Euro "))
            if (date, home, away) in seen:
                continue
            seen.add((date, home, away))
            year = next((y for y in re.findall(r"20\d\d", title)), date[:4])
            if "World Cup" in title:
                comp, season = "World Cup", year
            elif "Euro " in title:
                comp, season = "European Championship", year
            else:
                comp = next(c for k, c in (("FA Cup", "FA Cup"), ("League Cup", "League Cup"), ("EFL", "League Cup"),
                                           ("Champions", "Champions League"), ("Europa", "Europa League"))
                            if k in title)
                season = season_of(date)
            if "final" in title and "knockout" not in title:
                stage = "Final"
            elif "Group" in title:
                stage = "Group stage"
            else:
                heads = re.findall(r"^==+\s*(.*?)\s*==+\s*$", text[:start], re.M)
                stage = next((s for h in reversed(heads) for k, s in (
                    ("Round of 32", "Round of 32"), ("Round of 16", "Round of 16"), ("Quarter", "Quarter-final"),
                    ("Semi", "Semi-final"), ("Third", "Third place play-off"), ("Final", "Final"))
                    if k.lower() in h.lower()), "Knockout stage")
            meta = {"competition": comp, "stage": stage, "season": season, "date": date,
                    "venue": plain(box.get("stadium", "")), "home": home, "away": away, "score": score}
            famous = NATIONS if national else [c[0] for c in CLUBS.values()]
            sides = sorted((s for s, nm in (("home", home), ("away", away)) if nm in famous),
                           key=lambda s: famous.index({"home": home, "away": away}[s])
                           if national else random.Random(date + s).random())
            if not national and any(meta[s] in [CLUBS[b][0] for b in BIG6] for s in sides):
                sides = [s for s in sides if meta[s] in [CLUBS[b][0] for b in BIG6]]
            # both sides of early (pre-Transfermarkt) finals, one side otherwise
            sides = sides[:2 if stage == "Final" else 1]
            for side in sides:
                club_final = not national
                if club_final and date >= "2013-07-01" and comp != "League Cup":
                    continue  # covered by Transfermarkt
                table = tables[0 if side == "home" else 1]
                starters = [r for r in table if not r[4]]
                subs = sorted((r for r in table if r[4] and r[3] is not None), key=lambda r: r[3])
                if len(starters) != 11 or sum(r[0] == "GK" for r in starters) != 1 or any(
                        r[2] is None or r[0] not in WP_POS for r in starters + subs):
                    why["table"] += 1
                    continue
                out.append({
                    "meta": {**meta, "matchId": f"wp-{date}-{fold(home)}-{fold(away)}-{side}".replace(" ", "_"),
                             "side": side},
                    "formation": "", "nation": meta[side] if national else None,
                    "club": None if national else next(c[1] for c in CLUBS.values() if c[0] == meta[side]),
                    "rank": 1000 + (comp != "League Cup"),
                    "squad": [{"wp": r[2], "tm": None, "tmName": None, "min": r[3] if r[4] else None,
                               "pos": WP_POS[r[0]], "lat": lateral(r[0]), "shirt": r[1], "citizen": None}
                              for r in starters + subs]})
    print("wikipedia candidates", len(out), dict(why))
    return out


# ---------------------------------------------------------------- assembly
def player_facts(c, s, pages, wd):
    """(public player dict, None) or (None, reason)."""
    key = f"tm:{s['tm']}" if s["tm"] else f"wp:{s['title']}"
    info = wd.get(key) or ({"title": s["title"], "aliases": []} if not s["tm"] and s.get("title") else None)
    if not info:
        return None, "no article"
    page = pages.get(info["title"])
    parsed = page and parse_player(page[1])
    if not parsed:
        return None, "infobox"
    career, nats, box_name, youth = parsed
    date = c["meta"]["date"]
    year = int(date[:4])
    if c["club"] and not any(club_key(t) == club_key(c["club"]) and int(e["from"]) <= year <= int(e.get("to", 9999))
                             for e, t in career):
        return None, "match club not in career"
    if c["nation"]:
        if not any(t == c["nation"] for t, _, _ in nats):
            return None, "nation not in infobox"
        nation = c["nation"]
    elif nats:
        at = [n for n in nats if n[1] <= year <= n[2]]
        before = [n for n in nats if n[1] <= year]
        nation = (at or before or nats)[-1][0]
    else:
        nation = s["citizen"] or (youth[-1] if youth else None)  # uncapped
    if not nation:
        return None, "no nationality"
    nation = {"Republic of Ireland": "Republic of Ireland", "Korea Republic": "South Korea",
              "Cote d'Ivoire": "Ivory Coast", "USA": "United States"}.get(nation, nation)
    title = page[0]
    display = re.sub(r"\s*\(.*\)$", "", title)
    initials = " ".join(w[0].upper() + "." for w in re.split(r"[ \-]", display) if w)
    player = {"name": display, "accept": accept_list(display, [s["tmName"], box_name], info["aliases"], nation),
              "started": s["min"] is None, "position": s["pos"][0]}
    if s["shirt"] is not None:
        player["shirt"] = s["shirt"]
    if s["min"] is not None:
        player["minuteOn"] = s["min"]
    player.update(nationality=nation, career=[e for e, _ in career], initials=initials)
    return player, None


def build(cache: Path, target=1300):
    cache.mkdir(parents=True, exist_ok=True)
    for t in TABLES:
        if not (cache / f"{t}.csv.gz").exists():
            (cache / f"{t}.csv.gz").write_bytes(fetch(f"{TM}/{t}.csv.gz"))
    wp_store, wd_store = Store(cache / "wp_cache.json"), Store(cache / "wd_cache.json")
    wpc = wp_candidates(wp_store)
    tmc = tm_candidates(cache)
    # best-ranked matches, spread evenly over seasons
    by_season = collections.defaultdict(list)
    for c in sorted(tmc, key=lambda c: -c["rank"]):
        by_season[c["meta"]["season"]].append(c)
    quota = target // max(1, len(by_season))
    cands = wpc + [c for v in by_season.values() for c in v[:quota]]
    wikidata(wd_store, ids=[s["tm"] for c in cands for s in c["squad"] if s["tm"]])
    links = [s["wp"] for c in cands for s in c["squad"] if "wp" in s]
    link_pages = wiki_pages(wp_store, links, lead_only=True)
    for c in cands:
        for s in c["squad"]:
            if "wp" in s:
                s["title"] = link_pages[s["wp"]][0] if link_pages[s["wp"]] else s["wp"]
    wikidata(wd_store, titles=[s["title"] for c in cands for s in c["squad"] if "wp" in s])
    pages = wiki_pages(wp_store, [v["title"] for k, v in wd_store.d.items() if v and k.startswith("tm:")],
                       lead_only=True)
    pages.update({p[0]: p for p in link_pages.values() if p})
    puzzles, why, seen = [], collections.Counter(), set()
    for c in sorted(cands, key=lambda c: (c["meta"]["date"], c["meta"]["matchId"])):
        players = []
        for s in c["squad"]:
            p, reason = player_facts(c, s, pages, wd_store.d)
            if not p:
                why[reason] += 1
                break
            players.append((s, p))
        else:
            sig = (c["meta"]["date"], c["meta"]["side"], c["meta"]["home"][:6])
            if sig in seen or len({p["name"] for _, p in players}) != len(players):
                why["duplicate"] += 1
                continue
            seen.add(sig)
            starters, formation = layout([(s["pos"][0], s["pos"][1], s["lat"], p) for s, p in players[:11]],
                                         c["formation"])
            meta = {k: v for k, v in c["meta"].items() if v}
            puzzles.append({**meta, "formation": formation, "players": starters + [p for _, p in players[11:]]})
    OUT.parent.mkdir(exist_ok=True)
    data = json.dumps(puzzles, ensure_ascii=False, separators=(",", ":")).encode()
    OUT.write_bytes(gzip.compress(data, 9, mtime=0))
    print("dropped", dict(why))
    print(len(puzzles), "puzzles", OUT.stat().st_size, "bytes")
    print(sorted(collections.Counter(p["season"] for p in puzzles).items()))
    print(collections.Counter(p["competition"] for p in puzzles))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", type=Path, required=True)
    build(ap.parse_args().cache)
