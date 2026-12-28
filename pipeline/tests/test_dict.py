"""Checks of the committed Spanish dictionary (app/public/dict/es) and the builder's helpers."""
import json
import unicodedata

import pytest

from pipeline.build_dict import (MAX_GLOSS, MAX_READINGS, MAX_SHARD_BYTES, MAX_TOTAL_BYTES, OUT, clitic_suffix,
                                 describe, merge_forms, shard_of)

INDEX = json.loads((OUT / "index.json").read_text(encoding="utf-8"))


def look(word):
    path = OUT / f"{shard_of(word)}.json"
    return json.loads(path.read_text(encoding="utf-8")).get(word, []) if path.exists() else []


@pytest.mark.parametrize("key,shard", [("hablar", "ha"), ("a", "a_"), ("ñu", "nu"), ("año", "an"), ("él", "el"),
                                       ("última", "ul"), ("o'h", "o_"), ("3d", "__"), ("", "__")])
def test_shard_names(key, shard):
    assert shard_of(key) == shard


# key, lemma of the first reading, text its gloss contains, form
LOOKUPS = [
    ("hablábamos", "hablar", "speak", "imperfect, 1st pl"), ("niñas", "niña", "girl", "feminine plural"),
    ("dígame", "decir", "say", "imperative + me"), ("dárselo", "dar", "give", "infinitive + se + lo"),
    ("fue", "ser", "be", "preterite, 3rd sg"), ("como", "como", "like", ""), ("para", "para", "for", ""),
    ("sobre", "sobre", "about", ""), ("de", "de", "of", ""), ("la", "el", "the", "feminine"), ("que", "que", "that", ""),
    ("por", "por", "by", ""), ("se", "se", "oneself", ""), ("su", "su", "his", ""), ("están", "estar", "be", "present, 3rd pl"),
    ("había", "haber", "there was", "imperfect, 1st/3rd sg"), ("países", "país", "country", "plural"),
    ("gran", "grande", "great", "short form"), ("vino", "vino", "wine", ""), ("casa", "casa", "house", ""),
    ("gobierno", "gobierno", "government", ""), ("presidente", "presidente", "president", ""), ("fin", "fin", "end", ""),
    ("puede", "poder", "can", "present, 3rd sg"), ("años", "año", "year", "plural"), ("más", "más", "more", ""),
    ("sin", "sin", "without", ""), ("según", "según", "according", ""), ("dijeron", "decir", "say", "preterite, 3rd pl"),
    ("siendo", "ser", "be", "gerund"),
]


@pytest.mark.parametrize("key,lemma,gloss,form", LOOKUPS)
def test_lookups(key, lemma, gloss, form):
    first = look(key)[0]
    assert (first[0], first[3]) == (lemma, form) and gloss in first[2]


def test_ambiguous_words_keep_both_readings():
    assert [r[0] for r in look("fue")] == ["ser", "ir"]
    assert "venir" in [r[0] for r in look("vino")]


def test_schema_and_sizes():
    assert set(INDEX) == {"version", "source", "licence", "attribution", "entries", "shards"}
    assert INDEX["version"] == 1 and "CC BY-SA" in INDEX["licence"] and "Wiktionary" in INDEX["attribution"]
    files = sorted(p.stem for p in OUT.glob("*.json") if p.stem != "index")
    assert files == INDEX["shards"]
    entries = total = 0
    for name in files:
        raw = (OUT / f"{name}.json").read_bytes()
        total += len(raw)
        assert len(raw) <= MAX_SHARD_BYTES, name
        for key, readings in json.loads(raw).items():
            entries += 1
            assert shard_of(key) == name and key == unicodedata.normalize("NFC", key).lower(), key
            assert 1 <= len(readings) <= MAX_READINGS, key
            for r in readings:
                assert len(r) == 4 and all(isinstance(x, str) for x in r) and all(r[:3]), key
                assert len(r[2]) <= MAX_GLOSS + 10, key
    assert entries == INDEX["entries"] and total <= MAX_TOTAL_BYTES


def test_form_descriptions():
    assert describe({"indicative", "imperfect", "first-person", "plural"}) == "imperfect, 1st pl"
    assert describe({"participle", "feminine", "plural"}) == "past participle, fem pl"
    assert merge_forms(["present subjunctive, 3rd sg", "present subjunctive, 1st sg"]) == "present subjunctive, 1st/3rd sg"
    assert clitic_suffix("dárselo", "dar", {"infinitive"}) == "selo"
    assert clitic_suffix("dime", "decir", {"imperative"}) == "me"
    assert clitic_suffix("hablándoles", "hablar", {"gerund"}) == "les"
