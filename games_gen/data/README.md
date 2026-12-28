# Bundled data

## chess_puzzles.csv
Sample of the lichess puzzle database (https://database.lichess.org/#puzzles), CC0.
Rebuild: `python -m games_gen.sample_chess`.

## lineups.json.gz (Team Sheet)
Rebuild: `python -m games_gen.build_lineups --cache DIR` (about 250 MB of downloads; DIR outside the repo).

- Club matches, 2013/14 to July 2026: [transfermarkt-datasets](https://github.com/dcaribou/transfermarkt-datasets),
  published by its maintainer as CC0. The underlying data is collected from Transfermarkt, whose own terms
  restrict scraping, so keep this to personal use.
- Early finals, international tournament line-ups, players' senior careers and national teams:
  [Wikipedia](https://en.wikipedia.org/) articles, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/);
  this bank is an adaptation and carries the same licence for that material.
- Player-to-article mapping and name aliases: [Wikidata](https://www.wikidata.org/), CC0.

StatsBomb open data was used only to cross-check line-ups during development; none of it is included.
