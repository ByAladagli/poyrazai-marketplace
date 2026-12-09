#!/usr/bin/env bash
# Build a reviewed PoyrazAI changes archive beside the existing installation.
set -euo pipefail
umask 077
base=/opt/poyrazai
bundle=${1:?Usage: stage-source.sh /opt/poyrazai-staging/<release>.tgz}
case "$bundle" in /opt/poyrazai-staging/*.tgz) ;; *) exit 2;; esac
test "$(realpath "$base")" = "$base"
test -f "$bundle"
test -d /opt/poyrazai-staging
stage=$(mktemp -d /opt/poyrazai-staging/candidate-XXXXXXXX)
# Do not copy credentials, live DBs, or user-generated files into the build.
tar -C "$base" --exclude='.env' --exclude='./apps/web/.next' --exclude='./apps/admin/.next' --exclude='./apps/api/dist' --exclude='./packages/shared/dist' --exclude='./apps/api/data' --exclude='./apps/api/uploads' --exclude='*.tsbuildinfo' -cf - . |
  tar -C "$stage" -xf -
tar -tzf "$bundle" | awk '
  /(^\/|(^|\/)\.\.($|\/)|(^|\/)node_modules(\/|$)|(^|\/)\.env($|\/)|^apps\/api\/(uploads|data)(\/|$))/ { bad=1 }
  END { exit bad }
'
tar -C "$stage" -xzf "$bundle"
cd "$stage"
export NEXT_TELEMETRY_DISABLED=1
export PGLITE_DATA_DIR=memory://
unset DATABASE_URL REDIS_URL
pnpm -r build
pnpm test:api
printf 'STAGED=%s\n' "$stage"