#!/usr/bin/env bash
# Replaces the data branch with one parentless commit holding the JSON files, so history never grows.
set -euo pipefail

export GIT_AUTHOR_NAME='github-actions[bot]'
export GIT_AUTHOR_EMAIL='41898282+github-actions[bot]@users.noreply.github.com'
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
export GIT_INDEX_FILE="$PWD/out/data.index"
rm -f "$GIT_INDEX_FILE"

count=0
for f in feed games courses; do
  if [ -s "out/$f.json" ]; then
    blob=$(git hash-object -w "out/$f.json")
    git update-index --add --cacheinfo "100644,$blob,$f.json"
    count=$((count + 1))
  fi
done
if [ "$count" -eq 0 ]; then
  echo "Nothing to publish" >&2
  exit 1
fi

tree=$(git write-tree)
commit=$(git commit-tree "$tree" -m "Data $(date -u +%Y-%m-%dT%H:%MZ)")
git push --quiet --force origin "$commit:refs/heads/data"
echo "Published $count files"
