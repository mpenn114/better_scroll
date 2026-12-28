#!/usr/bin/env bash
# Builds out/{feed,games,courses}.json. A failed generator keeps its previous copy from the
# data branch and is listed in out/failed. Each generator has its own venv, so their pins cannot clash.
set -euo pipefail
rm -rf out && mkdir -p out

set +e
git ls-remote --exit-code origin refs/heads/data >/dev/null
found=$?
set -e
if [ "$found" -eq 0 ]; then
  git fetch --quiet --no-tags --depth=1 origin refs/heads/data
  for f in feed games courses; do
    git show "FETCH_HEAD:$f.json" > "out/previous_$f.json" 2>/dev/null || rm "out/previous_$f.json"
  done
elif [ "$found" -ne 2 ]; then
  echo "Could not reach origin; not risking the previous data" >&2
  exit 1
fi

# generate <name> <pip arguments> -- <python arguments>
generate() {
  local name=$1; shift
  local deps=()
  while [ "$1" != "--" ]; do deps+=("$1"); shift; done
  shift
  echo "::group::$name"
  if python -m venv "out/venv-$name" \
    && "out/venv-$name/bin/pip" install --quiet "${deps[@]}" \
    && "out/venv-$name/bin/python" "$@" \
    && [ -s "out/$name.json" ]; then
    echo "::endgroup::"
  else
    echo "::endgroup::"
    echo "::error::$name generator failed"
    echo "$name" >> out/failed
    rm -f "out/$name.json"
    if [ -f "out/previous_$name.json" ]; then cp "out/previous_$name.json" "out/$name.json"; fi
  fi
}

previous=()
if [ -f out/previous_feed.json ]; then previous=(--previous out/previous_feed.json); fi
generate feed -r pipeline/requirements.txt -- -m pipeline --out out/feed.json "${previous[@]}"
generate games -r games_gen/requirements.txt -- -m games_gen --out out/games.json
generate courses pyyaml -- courses/build_courses.py --out out/courses.json
