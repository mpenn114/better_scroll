#!/usr/bin/env python3
"""Validate courses/<id>/ and emit courses.json (type ``Courses`` in app/src/lib/types.ts).

Usage: python courses/build_courses.py --out out/courses.json

Needs Python 3.12+ and PyYAML. If node and app/node_modules/katex are present,
every maths expression is also rendered with KaTeX (throwOnError).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent
KATEX = ROOT.parent / "app" / "node_modules" / "katex"
FENCE = re.compile(r"^ {0,3}(`{3,}|~{3,})[ \t]*(.*?)[ \t]*$")
HTML = re.compile(r"<(?:!--|[A-Za-z][A-Za-z0-9-]*(?=[\s/>:])|/[A-Za-z])")
CODE_SPAN = re.compile(r"(?<![\\`])(`+)(?!`)(.+?)(?<!`)\1(?!`)", re.S)
INLINE = re.compile(r"(?<!\\)\$((?:\\.|[^$\\])+?)\$", re.S)
KATEX_JS = """
const katex = require(process.argv[1]);
const xs = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const bad = [];
xs.forEach((x, i) => {
  try { katex.renderToString(x.tex, {displayMode: x.display, throwOnError: true, strict: 'ignore'}); }
  catch (e) { bad.push([i, e.message]); }
});
process.stdout.write(JSON.stringify(bad));
"""


class Checker:
    """Collects errors and the maths expressions still to be rendered."""

    def __init__(self) -> None:
        self.errors: list[str] = []
        self.maths: list[tuple[str, int, str, bool]] = []

    def error(self, path: Path, line: int, msg: str) -> None:
        self.errors.append(f"{path}:{line}: {msg}")

    # -- markdown ---------------------------------------------------------
    def markdown(self, path: Path, line: int, text: str, fixed: bool = False) -> None:
        """Check maths and raw HTML. ``line`` is the line of the first line of
        ``text``; with ``fixed`` every message reports that line (YAML strings)."""
        para: list[tuple[int, str]] = []
        display: list[str] | None = None
        start = line

        def at(i: int) -> int:
            return line if fixed else line + i

        def flush() -> None:
            if not para:
                return
            first = para[0][0]
            joined = "\n".join(s for _, s in para)
            para.clear()

            def blank(m: re.Match) -> str:
                return re.sub(r"[^\n]", " ", m.group(0))

            joined = CODE_SPAN.sub(blank, joined)

            def where(pos: int) -> int:
                return at(first + joined.count("\n", 0, pos))

            def take(m: re.Match) -> str:
                tex = m.group(1)
                if tex != tex.strip() or not tex.strip():
                    self.error(path, where(m.start()),
                               f"inline maths has leading/trailing space or is empty: ${tex}$")
                self.maths.append((str(path), where(m.start()), tex, False))
                return blank(m)

            if "$$" in joined:
                self.error(path, where(joined.index("$$")), "'$$' must be alone on its own line")
                return
            rest = INLINE.sub(take, joined)
            stray = re.search(r"(?<!\\)\$", rest)
            if stray:
                self.error(path, where(stray.start()), "unbalanced '$'")
            tag = HTML.search(rest)
            if tag:
                self.error(path, where(tag.start()), f"raw HTML is not allowed: {tag.group(0)!r}")

        for i, s in enumerate(text.split("\n")):
            bare = re.sub(r"^(?:\s*>)*", "", s).strip()  # allow $$ in blockquotes
            if bare == "$$":
                if display is None:
                    flush()
                    display, start = [], i
                else:
                    tex = "\n".join(display).strip()
                    if not tex:
                        self.error(path, at(start), "empty display maths")
                    self.maths.append((str(path), at(start), tex, True))
                    display = None
            elif display is not None:
                display.append(re.sub(r"^(?:\s*>)+", "", s))
            elif not bare or re.match(r"(?:[-*+]|\d+\.)\s|#|\|", bare):
                flush()
                if bare:
                    para.append((i, s))
            else:
                para.append((i, s))
        if display is not None:
            self.error(path, at(start), "unbalanced '$$' (display maths never closed)")
        flush()

    def string(self, path: Path, line: int, data: dict, key: str) -> str:
        v = data.get(key)
        if not isinstance(v, str) or not v.strip():
            self.error(path, line, f"missing or non-string field '{key}'")
            return ""
        return v.strip()

    def yaml(self, path: Path, line: int, text: str, keys: set[str]) -> dict | None:
        try:
            data = yaml.safe_load(text)
        except yaml.YAMLError as e:
            mark = getattr(e, "problem_mark", None)
            self.error(path, line + (mark.line if mark else 0),
                       f"invalid YAML: {getattr(e, 'problem', e)}")
            return None
        if not isinstance(data, dict):
            self.error(path, line, "expected a YAML mapping")
            return None
        for k in data.keys() - keys:
            self.error(path, line, f"unknown field '{k}'")
        return data

    # -- fences -----------------------------------------------------------
    def quiz(self, path: Path, line: int, body: str) -> dict | None:
        d = self.yaml(path, line + 1, body, {"question", "options", "answer", "explain"})
        if d is None:
            return None
        q = self.string(path, line, d, "question")
        explain = self.string(path, line, d, "explain")
        opts, ans = d.get("options"), d.get("answer")
        if not (isinstance(opts, list) and len(opts) >= 2
                and all(isinstance(o, str) and o.strip() for o in opts)):
            self.error(path, line, "'options' must be a list of at least two non-empty strings")
            opts = []
        elif type(ans) is not int or not 0 <= ans < len(opts):
            self.error(path, line, f"bad answer index {ans!r} for {len(opts)} options")
        if "answer" not in d:
            self.error(path, line, "missing field 'answer'")
        opts = [o.strip() for o in opts]
        for s in (q, explain, *opts):
            self.markdown(path, line, s, fixed=True)
        return {"type": "quiz", "question": q, "options": opts, "answer": ans, "explain": explain}

    def card(self, path: Path, line: int, body: str) -> dict | None:
        d = self.yaml(path, line + 1, body, {"title", "body"})
        if d is None:
            return None
        card = {k: self.string(path, line, d, k) for k in ("title", "body")}
        for s in card.values():
            self.markdown(path, line, s, fixed=True)
        return card

    def derivation(self, path: Path, line: int, body: str) -> dict | None:
        head, sep, text = body.partition("\n---\n")
        if not sep:
            self.error(path, line, "derivation needs 'title: ...', then a '---' line, then the body")
            return None
        # The title is taken literally (YAML quotes optional), so colons and TeX are fine.
        m = re.fullmatch(r"title:[ \t]*(.+?)\s*", head.strip())
        if not m:
            self.error(path, line + 1, "missing field 'title'")
            return None
        title = m.group(1)
        if len(title) > 1 and title[0] == title[-1] and title[0] in "'\"":
            title = title[1:-1].replace("''", "'") if title[0] == "'" else title[1:-1]
        self.markdown(path, line + 1, title, fixed=True)
        if not text.strip():
            self.error(path, line, "empty derivation body")
        self.markdown(path, line + 2 + head.count("\n") + 1, text)
        return {"type": "derivation", "title": title, "text": text.strip()}

    # -- files ------------------------------------------------------------
    def lesson(self, path: Path) -> dict | None:
        lines = path.read_text(encoding="utf-8").split("\n")
        if lines[0].strip() != "---":
            self.error(path, 1, "missing YAML front matter")
            return None
        end = next((i for i in range(1, len(lines)) if lines[i].strip() == "---"), None)
        if end is None:
            self.error(path, 1, "front matter is never closed with '---'")
            return None
        meta = self.yaml(path, 2, "\n".join(lines[1:end]), {"title", "summary", "minutes"})
        if meta is None:
            return None
        title = self.string(path, 1, meta, "title")
        summary = self.string(path, 1, meta, "summary")
        minutes = meta.get("minutes")
        if type(minutes) is not int or minutes <= 0:
            self.error(path, 1, "missing or non-positive integer field 'minutes'")
        for s in (title, summary):
            self.markdown(path, 1, s, fixed=True)

        blocks: list[dict] = []
        cards: list[dict] = []
        md: list[str] = []
        md_line = i = end + 1

        def flush() -> None:
            text = "\n".join(md)
            if text.strip():
                self.markdown(path, md_line + 1, text)
                blocks.append({"type": "md", "text": text.strip("\n").rstrip()})
            md.clear()

        while i < len(lines):
            m = FENCE.match(lines[i])
            if not m:
                if not md:
                    md_line = i
                md.append(lines[i])
                i += 1
                continue
            flush()
            mark, info = m.group(1), m.group(2)
            close = re.compile(rf"^ {{0,3}}{mark[0]}{{{len(mark)},}}[ \t]*$")
            j = next((j for j in range(i + 1, len(lines)) if close.match(lines[j])), None)
            if j is None:
                self.error(path, i + 1, "unclosed fence")
                break
            body = "\n".join(lines[i + 1:j])
            if info in ("quiz", "derivation"):
                block = getattr(self, info)(path, i + 1, body)
                if block:
                    blocks.append(block)
            elif info == "card":
                card = self.card(path, i + 1, body)
                if card:
                    cards.append(card)
            else:
                self.error(path, i + 1, f"unknown fence '{info}' (use quiz, derivation or card)")
            i = j + 1
        flush()

        quizzes = sum(b["type"] == "quiz" for b in blocks)
        if not 2 <= quizzes <= 4:
            self.error(path, 1, f"lesson needs 2-4 quizzes, has {quizzes}")
        if not 1 <= len(cards) <= 2:
            self.error(path, 1, f"lesson needs 1-2 cards, has {len(cards)}")
        return {"id": path.stem, "title": title, "summary": summary, "minutes": minutes,
                "blocks": blocks, "cards": cards}

    def course(self, folder: Path) -> dict | None:
        path = folder / "course.json"
        try:
            d = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            self.error(path, e.lineno, f"invalid JSON: {e.msg}")
            return None
        if not isinstance(d, dict):
            self.error(path, 1, "expected a JSON object")
            return None
        course = {k: self.string(path, 1, d, k)
                  for k in ("id", "title", "subtitle", "description", "level")}
        if course["id"] and course["id"] != folder.name:
            self.error(path, 1, f"id '{course['id']}' does not match directory '{folder.name}'")
        for s in course.values():
            self.markdown(path, 1, s, fixed=True)
        if type(d.get("order")) is not int:
            self.error(path, 1, "missing or non-integer field 'order'")
        course["order"] = d.get("order") if type(d.get("order")) is int else 0

        pre = d.get("prerequisites")
        if not (isinstance(pre, list) and all(isinstance(p, str) for p in pre)):
            self.error(path, 1, "'prerequisites' must be a list of strings")
            pre = []
        refs = d.get("references")
        if not (isinstance(refs, list) and all(
                isinstance(r, dict) and isinstance(r.get("text"), str) and set(r) <= {"text", "url"}
                and isinstance(r.get("url", ""), str) for r in refs)):
            self.error(path, 1, "'references' must be a list of {text, url?}")
            refs = []
        for s in (*pre, *(r["text"] for r in refs)):
            self.markdown(path, 1, s, fixed=True)
        course["prerequisites"], course["references"] = pre, refs

        ids = d.get("lessons")
        if not (isinstance(ids, list) and ids and all(isinstance(x, str) for x in ids)):
            self.error(path, 1, "'lessons' must be a non-empty list of lesson ids")
            ids = []
        if len(set(ids)) != len(ids):
            self.error(path, 1, "duplicate lesson ids")
        for md in sorted(folder.glob("*.md")):
            if md.stem not in ids and md.name != "README.md":
                self.error(md, 1, "lesson file is not listed in course.json")
        course["lessons"] = []
        for lid in ids:
            file = folder / f"{lid}.md"
            if not file.is_file():
                self.error(path, 1, f"listed lesson '{lid}' has no file {file.name}")
                continue
            lesson = self.lesson(file)
            if lesson:
                course["lessons"].append(lesson)
        return course

    def render_maths(self) -> bool:
        """Render everything collected in one node process. False if unavailable."""
        node = shutil.which("node")
        if not node or not KATEX.is_dir():
            return False
        payload = json.dumps([{"tex": t, "display": d} for _, _, t, d in self.maths])
        run = subprocess.run([node, "-e", KATEX_JS, str(KATEX)], input=payload,
                             capture_output=True, text=True, encoding="utf-8")
        if run.returncode:
            self.errors.append(f"{KATEX}:1: KaTeX check failed to run: {run.stderr.strip()}")
            return True
        for i, msg in json.loads(run.stdout):
            path, line, tex, _ = self.maths[i]
            self.errors.append(f"{path}:{line}: {msg}")
        return True


def build(src: Path = ROOT, skip_invalid: bool = False) -> tuple[dict, list[str], list[str]]:
    """Return (Courses, errors, warnings)."""
    courses, errors, warnings = [], [], []
    for folder in sorted(p for p in src.iterdir() if p.is_dir()):
        if folder.name.startswith((".", "_")) or folder.name == "tests":
            continue
        if not (folder / "course.json").is_file():
            warnings.append(f"{folder}: no course.json, skipped")
            continue
        checker = Checker()
        course = checker.course(folder)
        if not checker.render_maths():
            warnings.append(f"{folder}: node/KaTeX unavailable, maths not rendered")
        errors += checker.errors
        if checker.errors and skip_invalid:
            warnings.append(f"{folder}: invalid, skipped")
        elif course:
            courses.append(course)
    courses.sort(key=lambda c: (c["order"], c["id"]))
    blob = json.dumps(courses, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    digest = hashlib.sha256(blob.encode()).hexdigest()[:16]
    return {"version": 1, "hash": digest, "courses": courses}, errors, warnings


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--src", type=Path, default=ROOT, help="directory of course folders")
    ap.add_argument("--skip-invalid", action="store_true",
                    help="leave invalid courses out instead of failing")
    args = ap.parse_args(argv)
    data, errors, warnings = build(args.src, args.skip_invalid)
    for w in warnings:
        print(f"warning: {w}", file=sys.stderr)
    for e in errors:
        print(f"error: {e}", file=sys.stderr)
    if errors and not args.skip_invalid:
        print(f"{len(errors)} error(s); nothing written", file=sys.stderr)
        return 1
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    n = sum(len(c["lessons"]) for c in data["courses"])
    print(f"wrote {args.out}: {len(data['courses'])} course(s), {n} lesson(s), hash {data['hash']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
