#!/usr/bin/env bash
# Build bản tĩnh và đăng lên nhánh gh-pages (GitHub Pages phục vụ từ nhánh này).
# Dùng: npm run deploy:pages            (chế độ chơi một mình)
#       SERVER_URL=https://xxx.onrender.com npm run deploy:pages   (bật nhiều người chơi)
set -euo pipefail
REPO_NAME="${PAGES_REPO:-san-dinh-ngu-hanh}"
export MSYS_NO_PATHCONV=1
VITE_BASE="/${REPO_NAME}/" VITE_SERVER_URL="${SERVER_URL:-none}" npm run build
TMP="$(mktemp -d)"
cp -r apps/web/dist/. "$TMP/"
touch "$TMP/.nojekyll"
cp "$TMP/index.html" "$TMP/404.html"
REMOTE="$(git remote get-url origin)"
cd "$TMP"
git init -q -b gh-pages
git add -A
git -c user.name="$(git -C "$OLDPWD" config user.name)" -c user.email="$(git -C "$OLDPWD" config user.email)" commit -q -m "Deploy GitHub Pages"
git push -f -q "$REMOTE" gh-pages
echo "Đã đăng lên gh-pages của ${REMOTE}"
