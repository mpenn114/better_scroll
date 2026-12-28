"""Run with: python -m unittest discover -s courses/tests (or pytest)."""
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import build_courses as bc  # noqa: E402

QUIZ = """```quiz
question: |-
  What is $1+1$?
options: ['1', '2']
answer: 1
explain: Arithmetic.
```
"""
LESSON = f"""---
title: T
summary: S.
minutes: 5
---
Text with $x^2$ and a price of \\$3.

$$
\\int_0^1 x\\,dx
$$

```derivation
title: Why: $a$
---
Because $a=a$.
```

{QUIZ}
{QUIZ}
```card
title: Hook
body: 'Fact about $n$.'
```
"""
COURSE = {"id": "c", "title": "C", "subtitle": "s", "description": "d", "level": "l", "order": 1,
          "prerequisites": [], "references": [{"text": "r"}], "lessons": ["01-a"]}


class BuildTest(unittest.TestCase):
    def run_build(self, lesson=LESSON, course=COURSE, extra=()):
        with tempfile.TemporaryDirectory() as tmp:
            d = Path(tmp) / "c"
            d.mkdir()
            (d / "course.json").write_text(json.dumps(course))
            (d / "01-a.md").write_text(lesson)
            for name in extra:
                (d / name).write_text(lesson)
            (Path(tmp) / "unfinished").mkdir()
            return bc.build(Path(tmp))

    def assert_error(self, fragment, **kw):
        errors = self.run_build(**kw)[1]
        self.assertTrue(any(fragment in e for e in errors), errors)
        self.assertRegex(errors[0], r":\d+: ")

    def test_valid(self):
        data, errors, warnings = self.run_build()
        self.assertEqual(errors, [])
        self.assertTrue(any("no course.json" in w for w in warnings))
        self.assertEqual(len(data["hash"]), 16)
        lesson = data["courses"][0]["lessons"][0]
        self.assertEqual([b["type"] for b in lesson["blocks"]], ["md", "derivation", "quiz", "quiz"])
        self.assertEqual(len(lesson["cards"]), 1)
        self.assertEqual(data["hash"], self.run_build()[0]["hash"])

    def test_errors(self):
        for fragment, lesson in [
            ("missing or non-string field 'title'", LESSON.replace("title: T\n", "")),
            ("bad answer index", LESSON.replace("answer: 1", "answer: 2", 1)),
            ("unclosed fence", LESSON + "```card\n"),
            ("unbalanced '$'", LESSON.replace("$x^2$", "$x^2")),
            ("unbalanced '$$'", LESSON + "\n$$\nx\n"),
            ("alone on its own line", LESSON + "\n$$x$$\n"),
            ("unknown fence", LESSON + "```python\n1\n```\n"),
            ("raw HTML", LESSON + "\n<br>\n"),
        ]:
            with self.subTest(fragment):
                self.assert_error(fragment, lesson=lesson)

    def test_unlisted_lesson(self):
        self.assert_error("not listed", extra=["02-b.md"])

    def test_less_than_in_maths_is_not_html(self):
        self.assertEqual(self.run_build(lesson=LESSON + "\n$a<b$ and 1 < 2.\n")[1], [])

    @unittest.skipUnless(shutil.which("node") and bc.KATEX.is_dir(), "KaTeX unavailable")
    def test_katex(self):
        self.assert_error("KaTeX parse error", lesson=LESSON.replace("x^2", "\\nosuchmacro"))


if __name__ == "__main__":
    unittest.main()
