# Feed pipeline

    pip install -r pipeline/requirements.txt
    python -m pipeline --out out/feed.json [--previous out/previous_feed.json]
    pytest pipeline/tests        # offline

Set `FASTEMBED_CACHE_PATH` to cache the embedding model (CI).

## Adding a source
Add a line to `sources.yaml`:

    - {slug: my-blog, name: My Blog, url: 'https://example.org/feed', topic: stats, kind: blog, max_items: 5, weight: 1.0}

`topic` is one of the app's topics (`spanish` sources also need `lang: es`); `kind` is `news`, `paper`, `blog` or `discussion` (news and discussion are
kept 4 days, blogs and papers 21). Optional: `include` / `exclude` regexes, `ai_reroute: true`, and
`type: arxiv` (the url is an API search query) or `type: crossref`. Run the pipeline and check the source's
row in the summary table. Slugs are features in the on-device model, so do not rename them.

Spanish sources need `about: <topic>` or `about_from: [topics]` (keyword rules in `about.py`; without either,
all rules apply). `football_only: true` keeps only football analytics papers, which are retained 180 days.

`pca.npz` is the fixed projection. Only refit (`python -m pipeline.fit_pca`) on purpose: it changes `embVersion`.
