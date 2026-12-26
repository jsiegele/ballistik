#!/bin/sh
# Legt dist/ in das öffentliche Pages-Repo. Commits mit der anonymen GitHub-Adresse, damit keine private Mail sichtbar wird.
set -eu
repo=jsiegele/ballistik-app
version=$(node -p "require('./package.json').version")
work=$(mktemp -d)
gh repo clone "$repo" "$work" -- -q
rsync -a --delete --exclude .git --exclude README.md --exclude LICENSE --exclude .nojekyll dist/ "$work/"
cd "$work"
git config user.name jsiegele
git config user.email 12658065+jsiegele@users.noreply.github.com
git add -A
git diff --cached --quiet && { echo "Keine Änderungen."; exit 0; }
git commit -q -m "Ballistik $version"
git push -q origin HEAD:main
echo "Veröffentlicht: https://jsiegele.github.io/ballistik-app/"
