"""Build the offline Spanish -> English dictionary in app/public/dict/es/.

    python -m pipeline.build_dict --raw DIR [--date YYYY-MM-DD]

DIR holds three downloads (not committed; see SOURCES for URLs): kaikki.jsonl (Wiktionary extract),
es_full.txt (word frequencies) and frequency.csv (lemma frequencies with the forms counted under each).

Keys are words as written (lower case, NFC, accents kept). Each maps to at most MAX_READINGS
[lemma, pos, gloss, form], best first. pipeline/dict_overrides.tsv replaces the readings of common
function words and of entries that the automatic ranking gets wrong.
"""
import argparse
import csv
import json
import logging
import re
import shutil
import unicodedata
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "app/public/dict/es"
OVERRIDES = Path(__file__).with_name("dict_overrides.tsv")
MAX_READINGS, MAX_GLOSS = 4, 90
MAX_SHARD_BYTES, MAX_TOTAL_BYTES = 1_200_000, 24_000_000
MIN_COUNT = 3  # a key must occur this often in the frequency list

SOURCES = {
    "kaikki.jsonl": "https://kaikki.org/dictionary/Spanish/kaikki.org-dictionary-Spanish.jsonl",
    "es_full.txt": "https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/es/es_full.txt",
    "frequency.csv": "https://raw.githubusercontent.com/doozan/spanish_data/master/frequency.csv",
}
ATTRIBUTION = (
    "Spanish-English definitions and inflections adapted from Wiktionary (en.wiktionary.org), via the "
    "kaikki.org extract (wiktextract), under CC BY-SA 4.0. Word ranking uses FrequencyWords by Hermit Dave "
    "(CC BY-SA 4.0, from OpenSubtitles) and the lemma frequency list of github.com/doozan/spanish_data "
    "(CC BY-SA 3.0). Entries were filtered, shortened and partly rewritten. The dictionary is CC BY-SA 4.0."
)

WORD = re.compile(r"[a-záéíóúüñàèìòùâêîôûç]+")
# Senses with these tags are never shown.
SKIP = {"obsolete", "archaic", "rare", "misspelling", "nonstandard", "uncommon", "dated", "pronunciation-spelling",
        "historical", "proscribed", "no-gloss", "empty-gloss"}
# These are only used if a word has nothing else.
REGIONAL = {"Mexico", "El-Salvador", "Chile", "Honduras", "Venezuela", "Rioplatense", "Peru", "Nicaragua", "Colombia",
            "Bolivia", "Guatemala", "Argentina", "Cuba", "Dominican-Republic", "Ecuador", "Canary-Islands",
            "Costa-Rica", "Puerto-Rico", "Paraguay", "Central-America", "Panama", "Philippines", "US",
            "South-America", "Uruguay", "Andalusia", "Caribbean", "Louisiana", "Lunfardo", "slang", "vulgar",
            "derogatory", "offensive", "childish", "regional", "dialectal", "Aragon", "Asturias", "Galicia",
            "Northern"}
POS = {"verb": "verb", "noun": "noun", "adj": "adj", "adv": "adv", "pron": "pron", "prep": "prep", "conj": "conj",
       "det": "det", "article": "article", "num": "num", "intj": "interj", "contraction": "contr", "name": "name",
       "particle": "particle"}
OPEN_POS = {"noun", "adj", "adv", "verb"}
FUNCTION_POS = {"prep", "conj", "pron", "det", "article", "contr", "adv", "num"}
CLITICS = ["me", "te", "se", "nos", "os", "lo", "la", "le", "los", "las", "les"]
CLITIC_RE = re.compile(r"(?:(?:me|te|se|nos|os)(?:lo|la|le|los|las|les)|me|te|se|nos|os|lo|la|le|los|las|les)$")


def key_of(word: str) -> str:
    return unicodedata.normalize("NFC", word).lower()


def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c))


def shard_of(key: str) -> str:
    s = strip_accents(key)
    if not s or not "a" <= s[0] <= "z":
        return "__"
    return s[0] + (s[1] if len(s) > 1 and "a" <= s[1] <= "z" else "_")


def shorten(gloss: str) -> str:
    """Drop explanatory parentheses and trailing punctuation from one Wiktionary gloss."""
    s = gloss
    for _ in range(3):
        s = re.sub(r"\s*\([^()]*\)", "", s)
    s = re.sub(r"\s+", " ", s).strip(" .;:,")
    if not s:  # the whole gloss was in parentheses
        s = gloss.strip(" ().;:,")
    if len(s) > MAX_GLOSS:
        cut = s[:MAX_GLOSS - 1]
        at = max(cut.rfind("; "), cut.rfind(", "))
        s = cut[:at] if at > 30 else cut[:cut.rfind(" ")].rstrip(",;:") + "…"
    return s


def join_glosses(glosses: list[str]) -> str:
    out, seen = [], set()
    for g in glosses:
        g = shorten(g)
        parts = {p.strip().lower() for p in re.split(r"[;,]", g)}
        if not g or parts <= seen:
            continue
        if out and len("; ".join(out + [g])) > MAX_GLOSS:
            continue
        out.append(g)
        seen |= parts
        if len(out) == 3:
            break
    return "; ".join(out)


def short_gloss(gloss: str, limit: int = 60) -> str:
    """Verb glosses repeat over many forms, so keep whole leading senses only."""
    if len(gloss) <= limit:
        return gloss
    cut = gloss[:limit + 1]
    at = cut.rfind("; ")
    at = at if at > 0 else cut.rfind(", ")
    return cut[:at] if at > 0 else gloss


def describe(tags: set[str]) -> str:
    """Wiktionary inflection tags -> 'imperfect, 1st pl'."""
    number = "pl" if "plural" in tags else "sg" if "singular" in tags else ""
    person = "1st" if "first-person" in tags else "2nd" if "second-person" in tags else \
        "3rd" if "third-person" in tags else ""
    who = " ".join(x for x in (person, number) if x)
    if "gerund" in tags:
        return "gerund"
    if "participle" in tags:
        extra = " ".join(x for x, t in (("fem", "feminine"), ("pl", "plural")) if t in tags)
        return "past participle" + (f", {extra}" if extra else "")
    if "infinitive" in tags:
        return "infinitive"
    if "imperative" in tags:
        mood = "imperative"
    else:
        tense = next((t for t in ("present", "preterite", "imperfect", "future", "conditional") if t in tags), "")
        mood = f"{tense} subjunctive".strip() if "subjunctive" in tags else tense
    if mood:
        return f"{mood}, {who}" if who else mood
    words = [w for w, t in (("feminine", "feminine"), ("plural", "plural")) if t in tags]
    return " ".join(words) or ("superlative" if "superlative" in tags else
                               "diminutive" if "diminutive" in tags else "")


def merge_forms(forms: list[str]) -> str:
    """'present, 1st sg' + 'present, 3rd sg' -> 'present, 1st/3rd sg'."""
    forms = list(dict.fromkeys(f for f in forms if f))
    if not forms:
        return ""
    head = forms[0].split(", ")[0]
    persons: dict[str, list[str]] = {}
    for f in forms:
        m = re.fullmatch(re.escape(head) + r", (1st|2nd|3rd) (sg|pl)", f)
        if m and m[1] not in persons.setdefault(m[2], []):
            persons[m[2]].append(m[1])
    if not persons:
        return forms[0]
    return head + ", " + " & ".join(f"{'/'.join(sorted(p))} {n}" for n, p in persons.items())


def clitic_suffix(form: str, lemma: str, tags: set[str]) -> str:
    """The object pronouns attached to a verb form: dárselo -> 'selo'."""
    plain = strip_accents(form)
    if "infinitive" in tags:
        stem = strip_accents(lemma.removesuffix("se"))
        rest = plain[len(stem):] if plain.startswith(stem) else ""
    elif "gerund" in tags:
        rest = plain[plain.rfind("ndo") + 3:] if "ndo" in plain else ""
    else:
        m = CLITIC_RE.search(plain)
        rest = m[0] if m else ""
    return rest if CLITIC_RE.fullmatch(rest) else ""


def clitic_desc(form: str, suffix: str) -> str:
    m = re.fullmatch(r"(me|te|se|nos|os)(lo|la|le|los|las|les)", suffix)
    return " + ".join([form.split(",")[0], *(m.groups() if m else [suffix])])


class Lemma:
    def __init__(self):
        self.glosses: list[str] = []
        self.fallback: list[str] = []
        self.reflexive: list[str] = []
        self.gender: set[str] = set()

    def gloss(self) -> str:
        return join_glosses(self.glosses or self.fallback)


def head_gender(entry: dict) -> set[str]:
    """The gender in a noun's headword line: "m", "f", "mf" or "mfbysense" (qualifiers after it ignored)."""
    for head in entry.get("head_templates", []):
        if head.get("name") == "es-noun":
            g = re.split(r"[^a-z]", head.get("args", {}).get("1", ""))[0]
            if g.startswith("mf"):
                return {"masculine", "feminine"}
            return {"masculine"} if g.startswith("m") else {"feminine"} if g.startswith("f") else set()
    return set()


def read_kaikki(path: Path, wanted: set[str]):
    """Returns ({(lemma, pos): Lemma}, {key: {(target, pos): [form descriptions]}}, {key: clitic readings})."""
    lemmas: dict[tuple[str, str], Lemma] = defaultdict(Lemma)
    inflected: dict[str, dict] = defaultdict(lambda: defaultdict(list))
    clitics: dict[str, dict] = defaultdict(lambda: defaultdict(list))
    with path.open(encoding="utf-8") as fh:
        for line in fh:
            d = json.loads(line)
            pos, word = POS.get(d["pos"]), key_of(d["word"])
            if not pos:
                continue
            for s in d.get("senses", []):
                tags = set(s.get("tags", []))
                glosses = s.get("glosses") or []
                if not glosses:
                    continue
                targets = s.get("form_of") or s.get("alt_of")
                if targets:
                    if word not in wanted:
                        continue
                    alt = "alt-of" in tags
                    if tags & {"obsolete", "misspelling", "nonstandard", "rare", "pronunciation-spelling"} \
                            or (tags & {"archaic", "dated"} and "superseded" not in glosses[-1]) \
                            or (alt and tags & REGIONAL) or (pos == "verb" and tags & {"with-voseo"}):
                        continue
                    if pos == "name":
                        continue
                    raw_target = key_of(targets[0].get("word", ""))
                    # "decir combined with me": a verb form with pronouns attached.
                    target, combined, _ = raw_target.partition(" combined with ")
                    if not WORD.fullmatch(target) or target == word:
                        continue
                    if combined or "combined-form" in tags:
                        suffix = clitic_suffix(word, target, tags) if pos == "verb" else ""
                        if suffix:
                            clitics[word][target, suffix].append(clitic_desc(describe(tags), suffix))
                    else:
                        desc = describe(tags)
                        if alt:
                            desc = "short form" if tags & {"apocopic", "abbreviation", "clipping"} else "variant spelling"
                        inflected[word][target, pos].append(desc)
                    continue
                # On a noun of two genders these describe one gender ("la fin" is archaic), not the meaning.
                if {"masculine", "feminine"} <= tags:
                    tags -= {"archaic", "nonstandard", "uncommon", "rare", "dated"}
                if tags & SKIP:
                    continue
                text = glosses[-1]
                if re.match(r"(a )?(female |male |unisex )?(given name|surname)|a diminutive of the", text) \
                        or "spelling alphabet" in text or "Latin script letter" in text or "letter of the Spanish" in text:
                    continue
                if not WORD.fullmatch(word):
                    continue
                entry = lemmas[word, pos]
                entry.gender |= head_gender(d) or tags & {"masculine", "feminine"}
                if tags & REGIONAL:
                    entry.fallback.append(text)
                else:
                    entry.glosses.append(text)
                    if pos == "verb" and tags & {"reflexive", "pronominal"}:
                        entry.reflexive.append(text)
            if pos != "verb":
                continue
            # Conjugation tables: every form, including those with attached pronouns.
            for f in d.get("forms", []):
                form, tags = key_of(f.get("form", "")), set(f.get("tags", []))
                if f.get("source") != "conjugation" or form not in wanted or not WORD.fullmatch(form) \
                        or tags & {"with-voseo", "negative", "table-tags", "inflection-template", "class"}:
                    continue
                if "combined-form" in tags:
                    suffix = clitic_suffix(form, word, tags)
                    if suffix:
                        clitics[form][word, suffix].append(clitic_desc(describe(tags), suffix))
                else:
                    inflected[form][word, "verb"].append(describe(tags))
    return lemmas, inflected, clitics


def read_frequency(path: Path):
    """frequency.csv -> {(lemma, pos): total}, {(form, lemma, pos): count}."""
    pos_map = {"v": "verb", "n": "noun", "art": "article", "determiner": "det", "contraction": "contr",
               "interj": "interj"}
    totals, forms = defaultdict(int), defaultdict(int)
    csv.field_size_limit(10_000_000)
    with path.open(encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            pos = pos_map.get(row["pos"], row["pos"])
            lemma = row["spanish"]
            totals[lemma, pos] += int(row["count"])
            for part in row["usage"].split("|"):
                n, _, form = part.partition(":")
                if form:
                    forms[form, lemma, pos] += int(n)
    return totals, forms


def noun_pos(entry: Lemma) -> str:
    g = entry.gender
    return "noun m/f" if len(g) == 2 else "noun m" if "masculine" in g else "noun f" if "feminine" in g else "noun"


def read_glosses(path: Path = OVERRIDES) -> dict[tuple[str, str], str]:
    """`@lemma<tab>pos<tab>gloss` lines: the gloss for every form of a word."""
    rows = (line[1:].split("\t") for line in path.read_text(encoding="utf-8").splitlines() if line.startswith("@"))
    return {(lemma, pos.split()[0]): gloss for lemma, pos, gloss in rows}  # "noun m" -> "noun"


def read_overrides(path: Path = OVERRIDES) -> dict[str, list]:
    out: dict[str, list] = defaultdict(list)
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line or line.startswith(("#", "@")):
            continue
        parts = line.split("\t")
        if len(parts) not in (4, 5):
            raise ValueError(f"{path.name}:{n}: want key, lemma, pos, gloss[, form]")
        key, lemma, pos, gloss = parts[:4]
        out[key].append([lemma, pos, gloss, parts[4] if len(parts) > 4 else ""])
    return dict(out)


def build(raw: Path):
    count: dict[str, int] = {}
    with (raw / "es_full.txt").open(encoding="utf-8") as fh:
        for line in fh:
            word, _, n = line.rstrip("\n").rpartition(" ")
            word = key_of(word)
            if int(n) >= MIN_COUNT and WORD.fullmatch(word):
                count[word] = count.get(word, 0) + int(n)
    totals, seen = read_frequency(raw / "frequency.csv")
    listed = {lemma for lemma, _ in totals}
    renamed = read_glosses()
    # Every lemma and listed word is wanted, plus forms of common verbs that subtitles happen not to use.
    wanted = set(count) | {f for f, _, _ in seen}
    wanted |= regular_news_forms(raw / "kaikki.jsonl", totals)
    lemmas, inflected, clitics = read_kaikki(raw / "kaikki.jsonl", wanted)
    logging.info("read %d lemmas, %d inflected keys", len(lemmas), len(inflected) + len(clitics))

    def weight(key: str, lemma: str, pos: str, direct: bool) -> float:
        if seen.get((key, lemma, pos)):
            return 1e9 + seen[key, lemma, pos]
        total = totals.get((lemma, pos), 0)
        if not total:
            # Not in the lemma list: if the spelling is listed under another part of speech, this one is rare.
            total = count.get(lemma, 0) * (0.001 if lemma in listed else 0.2)
        return total * (1.0 if direct else 0.05)

    entries: dict[str, list] = {}
    direct_keys = {w for w, _ in lemmas}
    for key in wanted & (direct_keys | set(inflected) | set(clitics)):
        found: dict[tuple, tuple[float, list]] = {}

        def add(lemma, pos, gloss, form, score):
            shown = noun_pos(lemmas[lemma, pos]) if pos == "noun" else POS.get(pos, pos)
            if gloss and ((lemma, pos) not in found or score > found[lemma, pos][0]):
                found[lemma, pos] = (score, [lemma, shown, renamed.get((lemma, pos), gloss), form])

        for pos in set(POS.values()):
            if (key, pos) in lemmas:
                e = lemmas[key, pos]
                add(key, pos, e.gloss(), "", weight(key, key, pos, True) * (0.01 if pos == "name" else 1))
        for (target, pos), descs in inflected.get(key, {}).items():
            form = merge_forms(descs)
            if (target, pos) not in lemmas:
                # A form of a form: the plural of a participle, or "mis" -> "mi" -> "mío".
                via = [(t, p) for t, p in inflected.get(target, {}) if (t, p) in lemmas and p == pos]
                if not via or not form:
                    continue
                target, pos = via[0]
                if pos == "verb":
                    form = "past participle, " + form.removeprefix("past participle, ") \
                        .replace("feminine", "fem").replace("plural", "pl")
            # An identical headword entry ("nueva", adj) is replaced by the fuller lemma ("nuevo").
            if (key, pos) in found and form in ("feminine", "plural", "feminine plural"):
                own = lemmas[key, pos]
                if len(own.glosses) <= 1:
                    del found[key, pos]
            gloss = lemmas[target, pos].gloss()
            add(target, pos, short_gloss(gloss) if pos == "verb" else gloss, form, weight(key, target, pos, False))
        for (target, suffix), descs in clitics.get(key, {}).items():
            e = lemmas.get((target, "verb"))
            if e is None:
                continue
            # "levantarse", "levantándose" are the reflexive verb; in "dígame" the pronoun is just an object.
            reflexive = e.reflexive if suffix == "se" and descs[0].split()[0] in ("infinitive", "gerund") else []
            gloss = join_glosses(reflexive) if reflexive else e.gloss()
            add(target, "verb", short_gloss(gloss), descs[0], weight(key, target, "verb", False))
        # A word that is itself a headword means that before it means an unattested form of something else.
        headwords = [s for (lemma, pos), (s, r) in found.items() if lemma == key and pos in OPEN_POS]
        if headwords:
            for k, (s, r) in found.items():
                if r[3] and s < 1e9:
                    found[k] = (min(s, max(headwords) * 0.5), r)
        # Interjections nobody was counted using ("puede!") only add noise.
        if len(found) > 1:
            found = {k: v for k, v in found.items() if k[1] != "intj" or v[0] >= 1e9}
        if found:
            ranked = sorted(found.values(), key=lambda v: (-v[0], v[1][1] not in FUNCTION_POS, v[1][0]))
            best = ranked[0][0]
            # Proper names and far less likely readings are noise next to a common word.
            entries[key] = [r for s, r in ranked if s >= best * 0.0005 or s >= 1000
                            or (not r[3] and r[0] == key and r[1].split()[0] in ("noun", "adj", "adv", "verb"))
                            ][:MAX_READINGS]

    entries.update(read_overrides())
    rank = {k: count.get(k, 0) for k in entries}
    for k in read_overrides():
        rank[k] = 10**12
    return entries, rank


def regular_news_forms(path: Path, totals: dict) -> set[str]:
    """Plain (no pronoun) third-person and participle forms of the 4000 commonest verbs."""
    verbs = sorted((k for k in totals if k[1] == "verb"), key=lambda k: -totals[k])[:4000]
    common = {lemma for lemma, _ in verbs}
    out = set()
    with path.open(encoding="utf-8") as fh:
        for line in fh:
            if '"pos": "verb"' not in line:
                continue
            d = json.loads(line)
            if d["word"] not in common:
                continue
            for f in d.get("forms", []):
                tags = set(f.get("tags", []))
                if f.get("source") == "conjugation" and not tags & {"combined-form", "with-voseo", "future-subjunctive"} \
                        and (tags & {"third-person", "gerund"} or "participle" in tags):
                    if not ({"future", "subjunctive"} <= tags):
                        out.add(key_of(f["form"]))
    return out


def write(entries: dict, rank: dict, date: str, out: Path = OUT) -> dict:
    shards: dict[str, list] = defaultdict(list)
    for key, readings in entries.items():
        line = f"{json.dumps(key, ensure_ascii=False)}:{json.dumps(readings, ensure_ascii=False, separators=(',', ':'))}"
        shards[shard_of(key)].append((-rank.get(key, 0), key, line, len(line.encode()) + 1))
    # Trim the rarest words so that no shard, nor the whole, is too big.
    cap = MAX_SHARD_BYTES
    while True:
        kept = {}
        for name, rows in shards.items():
            size, chosen = 2, []
            for _, key, line, n in sorted(rows):
                if size + n > cap:
                    break
                size += n
                chosen.append((key, line))
            kept[name] = (size, chosen)
        if sum(s for s, _ in kept.values()) <= MAX_TOTAL_BYTES:
            break
        cap = int(cap * 0.95)
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    for name, (_, chosen) in sorted(kept.items()):
        body = ",".join(line for _, line in sorted(chosen))
        (out / f"{name}.json").write_text("{" + body + "}", encoding="utf-8")
    index = {"version": 1, "source": f"Wiktionary via kaikki.org, built {date}", "licence": "CC BY-SA 4.0",
             "attribution": ATTRIBUTION, "entries": sum(len(c) for _, c in kept.values()), "shards": sorted(kept)}
    (out / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding="utf-8")
    logging.info("%d keys in %d shards (shard cap %d)", index["entries"], len(kept), cap)
    return index


def main() -> None:
    ap = argparse.ArgumentParser(prog="pipeline.build_dict")
    ap.add_argument("--raw", required=True, type=Path)
    ap.add_argument("--date", required=True, help="date the sources were downloaded")
    args = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    entries, rank = build(args.raw)
    write(entries, rank, args.date)


if __name__ == "__main__":
    main()
