#!/usr/bin/env bash
# Publishes a built bundle to the SPA bucket without breaking open tabs:
# assets, then other files, then index.html; then the release's manifest and the current-release
# pointer; then deletes assets neither this release nor the previous one uses.
# Usage: publish.sh <bucket> <dist-dir> <commit-sha>
# @spec PIPE-DEPLOY-003, PIPE-DEPLOY-004, PIPE-DEPLOY-005
set -euo pipefail

bucket="$1"
dist="$2"
sha="$3"
scripts="$(cd "$(dirname "$0")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

immutable='public, max-age=31536000, immutable'

aws s3 cp "$dist/assets" "s3://$bucket/assets" --recursive --cache-control "$immutable"
aws s3 cp "$dist" "s3://$bucket" --recursive --exclude 'assets/*' --exclude 'index.html' \
  --cache-control no-cache
aws s3 cp "$dist/index.html" "s3://$bucket/index.html" --cache-control no-cache

node "$scripts/releaseAssets.ts" manifest "$dist" > "$work/current.json"
aws s3 cp "$work/current.json" "s3://$bucket/.releases/$sha.json" --cache-control no-cache

previous=''
if aws s3 ls "s3://$bucket/.releases/current" > /dev/null 2>&1; then
  previous="$(aws s3 cp "s3://$bucket/.releases/current" - | tr -d '[:space:]')"
fi
printf '%s\n' "$sha" | aws s3 cp - "s3://$bucket/.releases/current" --cache-control no-cache

if [ -z "$previous" ] || [ "$previous" = "$sha" ]; then
  echo "No earlier release recorded; nothing to delete."
  exit 0
fi
if ! aws s3 ls "s3://$bucket/.releases/$previous.json" > /dev/null 2>&1; then
  echo "The previous release's manifest is missing; nothing to delete."
  exit 0
fi
aws s3 cp "s3://$bucket/.releases/$previous.json" "$work/previous.json"
aws s3api list-objects-v2 --bucket "$bucket" --prefix assets/ --output json > "$work/listing.json"

node "$scripts/releaseAssets.ts" stale "$work/listing.json" "$work/current.json" "$work/previous.json" |
  while IFS= read -r key; do
    aws s3 rm "s3://$bucket/$key"
  done
