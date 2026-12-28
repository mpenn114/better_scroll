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

## Feed
See `Feed` and `FeedItem` in types.ts. `emb` is base64 of `embDim` signed int8 values, of a
unit-normalised vector scaled by 127. The projection is fixed and versioned by `embVersion`,
so that learned weights stay meaningful between runs.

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
All are seeded by date, and unique-solution puzzles are verified by a solver.
| id | Name | Rules |
|---|---|---|
| `crowns` | Crowns | n x n coloured regions; one crown per row, column and region; none touching, even diagonally |
| `duo` | Duo | 6x6 binary fill; no three in a row; three of each per line; `=`/`x` edge constraints |
| `trail` | Trail | One path through every cell, visiting the numbers in order; walls block |
| `lineup` | Team Sheet | Name one side's starters and used subs from a high-profile match of the last 15 years; hints per player: nationality, career, initials |
| `chess` | Chess tactic | Puzzle from a bundled sample of the CC0 lichess database |
| `posterior` | Posterior | See draws from an unknown distribution and give an interval or probability; proper-scored against the exact posterior |
