#!/bin/sh
# Builds the game and puts it on GitHub Pages (the gh-pages branch), without touching dist.
set -e
cd "$(dirname "$0")"
[ -z "$(git status --porcelain)" ] || { echo 'Commit your changes first.'; exit 1; }
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
npx tsc
npx vite build --base=./ --outDir "$out" --emptyOutDir
touch "$out/.nojekyll"
from=$(git rev-parse --short HEAD) url=$(git remote get-url origin) name=$(git config user.name) email=$(git config user.email)
cd "$out"
git init -q -b gh-pages
git add -A
git -c user.name="$name" -c user.email="$email" commit -q -m "Site from $from"
git -c credential.helper='!gh auth git-credential' push -q --force "$url" gh-pages
