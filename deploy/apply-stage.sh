#!/usr/bin/env bash
# Apply an already tested stage to the existing three independently named PM2 apps.
# Backup all replaced source and build output; don't touch .env, data, or uploads.
set -euo pipefail
umask 077
base=/opt/poyrazai
stage=${1:?Usage: apply-stage.sh /opt/poyrazai-staging/candidate-...}
case "$stage" in /opt/poyrazai-staging/candidate-*) ;; *) exit 2;; esac
test "$(realpath "$stage")" = "$stage"
test "$(realpath "$base")" = "$base"
test -f "$stage/apps/api/dist/main.js"
test -d "$stage/packages/shared/dist"
test -d "$base/packages/shared/dist"
for app in web admin; do test -f "$stage/apps/$app/.next/BUILD_ID"; done
test -d "$base/apps/api/dist"
for app in web admin; do test -f "$base/apps/$app/.next/BUILD_ID"; done
for n in api web admin; do
  pid="$(pm2 pid "poyrazai-$n")"
  test "$pid" -gt 1
  test "$(readlink -f "/proc/$pid/cwd")" = "$base/apps/$n"
done
backup=$(mktemp -d /opt/poyrazai-staging/previous-XXXXXXXX)
test -d "$backup"
for folder in apps/api/src apps/api/test apps/web/src apps/admin/src packages/shared/src deploy; do
  test -d "$stage/$folder"
  test -d "$base/$folder"
  mkdir -p "$backup/$(dirname "$folder")"
  cp -a --reflink=auto "$base/$folder" "$backup/$folder"
done
if test -f "$base/.env.example"; then cp -a "$base/.env.example" "$backup/.env.example"; fi
cp -a "$base/apps/api/vitest.config.ts" "$backup/apps/api/vitest.config.ts"
health(){
  for i in {1..18}; do
    if curl -fsS --max-time 3 http://127.0.0.1:4100/api/v1/health -o /dev/null &&
       curl -fsS --max-time 3 http://127.0.0.1:4101/ -o /dev/null &&
       curl -fsS --max-time 3 http://127.0.0.1:4102/ -o /dev/null; then return 0; fi
    sleep 1
  done
  return 1
}
rollback(){
  trap - ERR
  for a in api web admin; do pm2 stop "poyrazai-$a" >/dev/null || true; done
  for x in packages/shared/dist apps/api/dist apps/web/.next apps/admin/.next; do
    if test -d "$backup/$x"; then
      if test -e "$base/$x"; then mv -T "$base/$x" "$backup/$(dirname "$x")/failed-${x##*/}"; fi
      mv -T "$backup/$x" "$base/$x"
    fi
  done
  # Running code is restored. Retain candidate and backup source for inspection.
  for a in api web admin; do pm2 restart "poyrazai-$a" >/dev/null || true; done
  health || true
  exit 1
}
trap rollback ERR
mv -T "$base/packages/shared/dist" "$backup/packages/shared/dist"
mv -T "$stage/packages/shared/dist" "$base/packages/shared/dist"
for x in apps/api/dist apps/web/.next apps/admin/.next; do
  a=$(basename "$(dirname "$x")")
  pm2 stop "poyrazai-$a" >/dev/null
  mv -T "$base/$x" "$backup/$x"
  mv -T "$stage/$x" "$base/$x"
  pm2 restart "poyrazai-$a" >/dev/null
done
health
for folder in apps/api/src apps/api/test apps/web/src apps/admin/src packages/shared/src deploy; do
  cp -a "$stage/$folder/." "$base/$folder/"
done
if test -f "$stage/.env.example"; then cp -a "$stage/.env.example" "$base/.env.example"; fi
cp -a "$stage/apps/api/vitest.config.ts" "$base/apps/api/vitest.config.ts"
trap - ERR
printf 'PoyrazAI deploy healthy; rollback snapshot retained.\n'