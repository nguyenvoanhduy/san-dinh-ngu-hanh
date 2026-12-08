#!/usr/bin/env bash
# Build bản tĩnh và đăng lên nhánh gh-pages (GitHub Pages phục vụ từ nhánh này).
# Dùng: npm run deploy:pages            (chế độ chơi một mình)
#       SERVER_URL=https://xxx.onrender.com npm run deploy:pages   (bật nhiều người chơi)
set -euo pipefail
REPO_NAME="${PAGES_REPO:-san-dinh-ngu-hanh}"
GIT_NAME="$(git config user.name)"
GIT_EMAIL="$(git config user.email)"
REMOTE="$(git remote get-url origin)"
# MSYS_NO_PATHCONV: tránh Git Bash (Windows) đổi "/repo/" thành đường dẫn ổ đĩa
MSYS_NO_PATHCONV=1 VITE_BASE="/${REPO_NAME}/" VITE_SERVER_URL="${SERVER_URL:-none}" npm run build
TMP="$(mktemp -d)"
cp -r apps/web/dist/. "$TMP/"
touch "$TMP/.nojekyll"
cp "$TMP/index.html" "$TMP/404.html"
cd "$TMP"
git init -q -b gh-pages
git add -A
git -c user.name="$GIT_NAME" -c user.email="$GIT_EMAIL" commit -q -m "Deploy GitHub Pages"
git push -f -q "$REMOTE" gh-pages
echo "Đã đăng lên gh-pages của ${REMOTE}"
