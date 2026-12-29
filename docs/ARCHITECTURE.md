# Better Scroll: architecture and contracts

A personal Android app: a finite, learning feed of news and preprints, theory courses, and daily puzzles.
No server. Everything runs either in a scheduled GitHub Action or on the phone.

```
GitHub Action (cron)                      Phone (Capacitor + React + TypeScript)
  pipeline/   RSS/Atom/API -> feed.json      fetches JSON from the data branch
  games_gen/  seeded puzzles -> games.json   ranks with an on-device Bayesian model
  courses/    markdown -> courses.json       interactions never leave the device
        \-> force-pushed single commit on the `data` branch -> raw.githubusercontent.com
```

Build-time copies of the three JSON files live in `app/public/seed/`, so the app works
offline and before the first Action run.

## Ownership
| Path | Contents |
|---|---|
| `pipeline/` | Python package: sources.yaml, fetching, dedupe, embedding, feed.json |
| `games_gen/` | Python package: puzzle generators and solvers, games.json |
| `courses/` | Course markdown and `build_courses.py` |
| `app/` | Vite + React + TS app; `app/android/` is the Capacitor project |
| `app/src/lib/types.ts` | TypeScript version of every contract below (source of truth) |

CLIs (all run from the repo root):
- `python -m pipeline --out out/feed.json [--previous out/previous_feed.json]`
- `python -m games_gen --out out/games.json [--date YYYY-MM-DD] [--days 7]`
- `python courses/build_courses.py --out out/courses.json` (validates; nonzero exit on error)

## Topics
`football cricket chess ai tech stats ml politics spanish`
`ai`/`tech` are news and commentary; `stats`/`ml` are mostly preprints and blogs. `politics` is "Politics & current affairs": key headlines and analysis, about half UK politics, the rest UK and world news.

## Live scores (`app/src/scores/`)
Fetched by the phone itself, with no key, cookie or referrer, from the unofficial feed behind bbc.co.uk/sport
scores pages (`web-cdn.api.bbci.co.uk/wc-poll-data/container/sport-data-scores-fixtures`, football and cricket). It is
undocumented and may change, so parsing is defensive and failure only hides the strip or shows "Scores unavailable".
Polled every 30 s while on screen with a match in play, otherwise every 5 min; never in the background.

## Feed
See `Feed` and `FeedItem` in types.ts. `emb` is base64 of `embDim` signed int8 values, of a
unit-normalised vector scaled by 127. The projection is fixed and versioned by `embVersion`,
so that learned weights stay meaningful between runs.

`about` names a second interest of an item. Every Spanish article has one (from its source or keyword
rules, `pipeline/about.py`; what matches no interest is dropped), balanced to about 8 football, 8 AI/tech,
5 maths/statistics, 3 chess and 4 politics. Football analytics papers (arXiv, JQAS, JSA, IJCSS) are `stats`/`ml`
with `about: 'football'`: up to 45, kept 180 days from publication, with `firstSeen` = `publishedAt`.
The app weighs `t:<about>` as a further feature, drops items whose `about` is set to 'none', and holds
football papers to 25-40% of the papers in a session.

`spanish` items carry `lang: 'es'`; the reader then offers tap-a-word (`assets/reader/words.js`, `app/src/spanish/`),
with the dictionary in `app/public/dict/es/` and on-device sentence translation (ML Kit).
The pipeline language-filters these items as Spanish, never merges them with English ones, and embeds them with
the English model after subtracting the average Spanish-English offset of `pipeline/es_pairs.tsv`.

## Recommender (on device, `app/src/lib/recommender.ts`)
Bayesian logistic regression. Features: intercept, embedding, topic one-hot, source one-hot, keyed by name so
new sources enter at the prior. Gaussian posterior with full covariance, updated online by a Laplace step
with weighted (fractional) likelihood, plus mild forgetting towards the prior. Ranking is Thompson sampling: draw
theta once per refresh, score, combine with recency and buzz, then greedily diversify.

## Spanish dictionary
`app/public/dict/es/` (JS: `fetch('dict/es/<file>')`; Java: asset `public/dict/es/<file>`), built by
`python -m pipeline.build_dict --raw DIR --date YYYY-MM-DD` (downloads listed in that file, not committed).
Hand corrections are in `pipeline/dict_overrides.tsv`.
- Key: the word as written, lower case, NFC, accents kept.
- Shard file: first two letters of the key without diacritics (n for ñ), `_` as second character if there is
  none or it is not a-z; `__.json` if the first is not a-z. E.g. `ha.json`, `a_.json`.
- A shard is `{key: [[lemma, pos, gloss, form], ...]}`, at most 4 readings, best first; `form` is `""` for a headword.
- `index.json`: `{version, source, licence, attribution, entries, shards}`. Licence CC BY-SA 4.0 (see licences.txt).

## Courses
```
courses/<course-id>/course.json   {id,title,subtitle,description,level,order,prerequisites:[text],
                                   references:[{text,url?}],lessons:["01-slug",...]}
courses/<course-id>/01-slug.md
```
Lesson file: YAML front matter `title`, `summary` (one sentence), `minutes` (int); then markdown.
Maths is KaTeX: `$inline$`, and `$$` on its own line before and after display maths. No raw HTML. Custom fences:

    ```quiz
    question: Markdown with $maths$
    options:
      - first
      - second
    answer: 1        # zero-based index
    explain: Why.
    ```

    ```derivation
    title: Proof of the lemma
    ---
    markdown body, shown collapsed
    ```

    ```card
    title: Short hook
    body: One or two sentences with $maths$, standalone; shown in the feed as a teaser
    ```
Quiz and card fences are YAML; use `|-` block scalars or single quotes for strings containing maths or colons.
Every lesson has 1-2 cards and 2-4 quizzes.

## Games (names are ours)
All are seeded by date, and every answer is re-checked by `python -m games_gen.validate`.
A day in an older or newer `games.json` may lack a game or carry one the app does not know; the app offers the ones both have.
| id | Name | Rules |
|---|---|---|
| `challenge` | Challenge | Three school-maths-challenge style problems, easiest first; five options or a whole number; two tries each (10 marks, then 5; a hint costs 2) |
| `code` | Code | Two short Python puzzles of different kinds: output, bug line, blank or running time; one attempt each |
| `target` | Target | Make a three-digit number from six with + - x / and whole positive steps; every puzzle needs at least five of the six |
| `lineup` | Team Sheet | Name one side's starters and used subs from a high-profile match of the last 15 years; hints per player: nationality, career, initials |
| `chess` | Chess tactic | Puzzle from a bundled sample of the CC0 lichess database |
| `posterior` | Posterior | See draws from an unknown distribution and give an interval or probability; proper-scored against the exact posterior |
