#!/usr/bin/env bash
# Rebuilds the database from the migrations and runs every *.test.sql against it.
# Uses DATABASE_URL (a throwaway server) when set, otherwise starts a temporary one.
#   SHAPE=live ./run.sh            start from the tables and triggers the live database had
#   UPTO=20260325200000 ./run.sh access   run "access" against an older schema
set -euo pipefail
cd "$(dirname "$0")"
if [[ -z "${DATABASE_URL:-}" ]]; then
  bin=$(ls -d /usr/lib/postgresql/*/bin /opt/homebrew/opt/postgresql*/bin 2>/dev/null | tail -1 || true)
  tmp=$(mktemp -d); as=()
  if [[ $EUID -eq 0 ]]; then chown postgres "$tmp"; as=(runuser -u postgres --); fi
  "${as[@]}" "$bin/initdb" -D "$tmp/data" -U postgres -A trust >/dev/null
  "${as[@]}" "$bin/pg_ctl" -D "$tmp/data" -o "-k $tmp -c listen_addresses=''" -w start >/dev/null
  trap '"${as[@]}" "$bin/pg_ctl" -D "$tmp/data" -m immediate stop >/dev/null; rm -rf "$tmp"' EXIT
  DATABASE_URL="postgresql://postgres@/postgres?host=$tmp"
fi
sql() { psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -o /dev/null "$@"; }
export PGOPTIONS='-c client_min_messages=warning'
sql -f platform.sql
for m in ../migrations/*.sql; do
  v=$(basename "$m"); [[ -n "${UPTO:-}" && "${v%%_*}" > "$UPTO" ]] && continue
  # The live database had its own versions of some tables when the access rules arrived.
  [[ "${SHAPE:-}" == live && "$v" == 20261226000000* ]] && sql -f live_shape.sql
  sql -f "$m"
done
sql -f helpers.sql
fail=0
for t in ${1:-*}.test.sql; do
  echo "── ${t%.test.sql}"
  out=$( { echo 'BEGIN;'; cat "$t"; echo 'RESET ROLE; \o'
           echo "SELECT CASE WHEN ok THEN '  ok    ' ELSE '  FAIL  ' END || name || CASE WHEN ok OR coalesce(detail,'')='' THEN '' ELSE '  ['||detail||']' END FROM test.results ORDER BY n; ROLLBACK;"
         } | psql "$DATABASE_URL" -X -q -At -v ON_ERROR_STOP=1 -v cases="$(cat match_cases.json)" -o /dev/null )
  echo "$out"; bad=$(grep -c '^  FAIL' <<<"$out" || true); fail=$((fail + bad))
  echo "   $(grep -c '^  ok' <<<"$out" || true) passed, $bad failed"
done
exit $((fail > 0))
