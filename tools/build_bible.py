#!/usr/bin/env python3
"""Build app/public/bible/ from the publishers' public-domain USFM archives.

    python3 -I tools/build_bible.py [--cache DIR]

The archives are untrusted input: members are read into memory and parsed as text;
nothing is extracted to disk or executed.
"""
import argparse
import json
import re
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

SOURCES = {
    "bsb": {
        "name": "Berean Standard Bible",
        "short": "BSB",
        "url": "https://bereanbible.com/bsb_usfm.zip",
    },
    "web": {
        "name": "World English Bible, British Edition",
        "short": "WEBBE",
        "url": "https://ebible.org/Scriptures/engwebpb_usfm.zip",
    },
}

# id:name:chapters, in canonical order; the first 39 are the Old Testament.
BOOKS = """GEN:Genesis:50 EXO:Exodus:40 LEV:Leviticus:27 NUM:Numbers:36 DEU:Deuteronomy:34
JOS:Joshua:24 JDG:Judges:21 RUT:Ruth:4 1SA:1_Samuel:31 2SA:2_Samuel:24 1KI:1_Kings:22 2KI:2_Kings:25
1CH:1_Chronicles:29 2CH:2_Chronicles:36 EZR:Ezra:10 NEH:Nehemiah:13 EST:Esther:10 JOB:Job:42
PSA:Psalms:150 PRO:Proverbs:31 ECC:Ecclesiastes:12 SNG:Song_of_Songs:8 ISA:Isaiah:66 JER:Jeremiah:52
LAM:Lamentations:5 EZK:Ezekiel:48 DAN:Daniel:12 HOS:Hosea:14 JOL:Joel:3 AMO:Amos:9 OBA:Obadiah:1
JON:Jonah:4 MIC:Micah:7 NAM:Nahum:3 HAB:Habakkuk:3 ZEP:Zephaniah:3 HAG:Haggai:2 ZEC:Zechariah:14
MAL:Malachi:4 MAT:Matthew:28 MRK:Mark:16 LUK:Luke:24 JHN:John:21 ACT:Acts:28 ROM:Romans:16
1CO:1_Corinthians:16 2CO:2_Corinthians:13 GAL:Galatians:6 EPH:Ephesians:6 PHP:Philippians:4
COL:Colossians:4 1TH:1_Thessalonians:5 2TH:2_Thessalonians:3 1TI:1_Timothy:6 2TI:2_Timothy:4
TIT:Titus:3 PHM:Philemon:1 HEB:Hebrews:13 JAS:James:5 1PE:1_Peter:5 2PE:2_Peter:3 1JN:1_John:5
2JN:2_John:1 3JN:3_John:1 JUD:Jude:1 REV:Revelation:22"""
BOOKS = [(i, n.replace("_", " "), int(c)) for i, n, c in (b.split(":") for b in BOOKS.split())]

# Markers that start a block of running text -> compact type.
TEXT = {"p": "p", "m": "m", "nb": "m", "mi": "mi", "pi1": "pi", "pc": "pc", "qr": "qr",
        "q": "q1", "q1": "q1", "q2": "q2", "q3": "q2", "li1": "li1", "li2": "li2", "lf": "m", "d": "d"}
HEADINGS = {"s1": "s", "s": "s", "s2": "s2", "ms": "ms", "ms1": "ms", "sp": "sp", "qa": "qa"}
IGNORED = re.compile(r"^\\(id|ide|h|toc\d|mt\d?|mr|sr|r|cl|ip|is\d|ili\d?|rem)\b.*$", re.M)
MARKER = re.compile(r"\\([a-z]+\d?)(?![a-z0-9*])[ \t]?")


def clean(usfm: str) -> str:
    usfm = usfm.replace("\ufeff", "").replace("\r", "")
    usfm = re.sub(r"\\(f|fe|x) .*?\\\1\*", "", usfm, flags=re.S)
    usfm = IGNORED.sub("", usfm)
    usfm = re.sub(r"\\\+?(w|wh) ([^|\\]*)(?:\|[^\\]*)?\\\+?\1\*", r"\2", usfm)
    return re.sub(r"\\\+?(add|wj|qs|k|bk|fv|nd|it|sc)(\*| )", "", usfm)


def tidy(s: str) -> str:
    s = re.sub(r"\s+", " ", s.replace("~", " ").replace("//", " ")).strip()
    return re.sub(r" ([,.;:?!’”])", r"\1", s)


def parse(usfm: str):
    """Return chapters; each is a list of blocks [type, segment...].

    A segment is [verse, text] where a verse starts, or a bare string continuing one.
    Headings are [type, text] and stanza breaks are ["b"].
    """
    chapters, block, blocks = [], None, None
    usfm = clean(usfm)
    matches = list(MARKER.finditer(usfm))
    for i, m in enumerate(matches):
        tag = m.group(1)
        body = usfm[m.end(): matches[i + 1].start() if i + 1 < len(matches) else len(usfm)]
        if tag == "c":
            assert int(body.split()[0]) == len(chapters) + 1, f"chapter order at {body[:9]!r}"
            blocks, block = [], None
            chapters.append(blocks)
        elif blocks is None:
            continue
        elif tag == "v":
            num, _, text = body.strip().partition(" ")
            if block is None:
                block = ["p"]
                blocks.append(block)
            block.append([int(num.split("-")[0]), tidy(text)])
        elif tag in TEXT:
            block = [TEXT[tag]]
            blocks.append(block)
            if tidy(body):
                block.append(tidy(body))
        elif tag in HEADINGS:
            block = None
            if tidy(body):
                blocks.append([HEADINGS[tag], tidy(body)])
        elif tag == "b":
            block = None
            blocks.append(["b"])
        else:
            raise SystemExit(f"unknown marker \\{tag}")
    return [finish(ch) for ch in chapters]


def finish(blocks):
    """Drop verses the translation omits (number only, no text), empty blocks and BSB psalm ranges."""
    filled = set()
    current = 0
    for b in blocks:
        if b[0] in HEADINGS.values() or b[0] == "b":
            continue
        for seg in b[1:]:
            if isinstance(seg, list):
                current = seg[0]
                if seg[1]:
                    filled.add(current)
            elif seg:
                filled.add(current)
    out = []
    for b in blocks:
        if b[0] == "d" and re.fullmatch(r"\[?Psalms? [\d–-]+\]?", " ".join(s for s in b[1:] if isinstance(s, str))):
            continue
        if b[0] not in HEADINGS.values() and b[0] != "b":
            b = [b[0]] + [s for s in b[1:] if (s[0] in filled if isinstance(s, list) else s)]
            if len(b) == 1:
                continue
        if b == ["b"] and (not out or out[-1] == ["b"]):
            continue
        out.append(b)
    while out and (out[-1] == ["b"]):
        out.pop()
    return out


def verses_of(chapter):
    return [s[0] for b in chapter for s in b[1:] if isinstance(s, list)]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--cache", type=Path, help="directory for downloaded zips (default: fresh temp dir)")
    args = ap.parse_args()
    cache = args.cache or Path(tempfile.mkdtemp(prefix="bible-"))
    cache.mkdir(parents=True, exist_ok=True)
    out = Path(__file__).resolve().parent.parent / "app" / "public" / "bible"
    index = {"books": [{"id": i, "name": n, "chapters": c} for i, n, c in BOOKS], "translations": []}
    total = 0
    for tid, src in SOURCES.items():
        path = cache / src["url"].rsplit("/", 1)[1]
        if not path.exists():
            req = urllib.request.Request(src["url"], headers={"User-Agent": "bible-build/1"})
            with urllib.request.urlopen(req, timeout=120) as r:
                path.write_bytes(r.read(30_000_000))
        found = {}
        with zipfile.ZipFile(path) as z:
            for info in z.infolist():
                if not info.filename.lower().endswith(".usfm"):
                    continue
                assert info.file_size < 5_000_000, info.filename
                text = z.read(info).decode("utf-8-sig")
                m = re.match(r"\\id (\w{3})", text)
                if m and m.group(1) in {b[0] for b in BOOKS}:
                    found[m.group(1)] = text
        assert len(found) == 66, f"{tid}: {len(found)} books"
        (out / tid).mkdir(parents=True, exist_ok=True)
        counts, omitted, nverses = {}, [], 0
        for bid, name, nch in BOOKS:
            chapters = parse(found[bid])
            assert len(chapters) == nch, f"{tid} {bid}: {len(chapters)} chapters"
            last = []
            for c, ch in enumerate(chapters, 1):
                vs = verses_of(ch)
                assert vs and vs == sorted(set(vs)), f"{tid} {bid} {c}: verse order"
                omitted += [f"{bid} {c}:{v}" for v in range(1, vs[-1]) if v not in set(vs)]
                last.append(len(vs))
                nverses += len(vs)
            data = json.dumps(chapters, ensure_ascii=False, separators=(",", ":"))
            strings = re.sub(r'\[?"(p|m|mi|pi|pc|qr|q1|q2|li1|li2|d|s|s2|ms|sp|qa|b)"', "", data)
            bad = re.search(r"\\\\|\||strong=|\\[a-z]|[*<>]", strings)
            assert not bad, f"{tid} {bid}: leftover markup near {strings[max(0, bad.start() - 40):bad.end() + 40]!r}"
            (out / tid / f"{bid}.json").write_text(data, encoding="utf-8")
            counts[bid] = last
        assert 30_900 <= nverses <= 31_200, f"{tid}: implausible verse count {nverses}"
        assert len(omitted) < 40, f"{tid}: too many gaps {omitted}"
        size = sum(f.stat().st_size for f in (out / tid).glob("*.json"))
        total += size
        index["translations"].append({"id": tid, "name": src["name"], "short": src["short"]})
        print(f"{tid}: 66 books, {sum(c for *_, c in BOOKS)} chapters, {nverses} verses, "
              f"{size / 1e6:.2f} MB, omitted: {', '.join(omitted) or 'none'}")
    assert sum(c for *_, c in BOOKS) == 1189
    (out / "index.json").write_text(json.dumps(index, separators=(",", ":")), encoding="utf-8")
    assert total < 12_000_000, total
    print(f"total {total / 1e6:.2f} MB")


if __name__ == "__main__":
    sys.exit(main())
