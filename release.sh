#!/usr/bin/env bash
set -euo pipefail

# ---- Prompts ----
read -rp "New version (e.g. 1.1.1): " VERSION
read -rsp "GitHub token (GH_TOKEN): " GH_TOKEN; echo
read -rp "Commit message (default: Release v${VERSION}): " COMMIT_MSG
COMMIT_MSG="${COMMIT_MSG:-Release v${VERSION}}"

if [[ -z "$VERSION" || -z "$GH_TOKEN" ]]; then
  echo "Version and token are required." >&2
  exit 1
fi

export GH_TOKEN

echo "==> Bumping package.json to ${VERSION}"
npm version "$VERSION" --no-git-tag-version

echo "==> Removing old release/ (with sudo for root-owned files)"
sudo rm -rf release

echo "==> Building & publishing AppImage + NSIS (.exe)"
npm run dist -- --linux AppImage --win nsis --publish always

echo "==> Committing and tagging"
git add .
git commit -m "$COMMIT_MSG"
git tag -a "v${VERSION}" -m "v${VERSION}"

BRANCH="$(git rev-parse --abbrev-ref HEAD)"
echo "==> Pushing ${BRANCH} and tag v${VERSION}"
git push origin "$BRANCH"
git push origin "v${VERSION}"

echo "==> Done. Release v${VERSION} published."
