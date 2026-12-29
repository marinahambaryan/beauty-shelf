#!/usr/bin/env bash
# Builds a throwaway database from the Supabase migrations + test fixture catalogue and runs the
# database test suite (RLS, constraints, RPCs) against it.
#
# Plain PostgreSQL (default):  TEST_DB_ADMIN_URL=postgresql://postgres:postgres@localhost:5432/postgres npm run test:db
# Local Supabase stack:        run `supabase db reset` first, then
#                              DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55322/postgres SKIP_DB_BUILD=1 npm run test:db
set -euo pipefail
cd "$(dirname "$0")/.."

ADMIN_URL="${TEST_DB_ADMIN_URL:-postgresql://postgres:postgres@localhost:5432/postgres}"
DB_NAME="${TEST_DB_NAME:-beauty_shelf_test}"

if [[ "${SKIP_DB_BUILD:-0}" != "1" ]]; then
  psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -q -c "drop database if exists $DB_NAME with (force);" -c "create database $DB_NAME;"
  DB_URL="${ADMIN_URL%/*}/$DB_NAME"
  psql "$DB_URL" -v ON_ERROR_STOP=1 -q -f supabase/tests/shim/vanilla_postgres_shim.sql
  for f in supabase/migrations/*.sql; do
    psql "$DB_URL" -v ON_ERROR_STOP=1 -q -f "$f"
  done
  psql "$DB_URL" -v ON_ERROR_STOP=1 -q -f supabase/seed.sql
  psql "$DB_URL" -v ON_ERROR_STOP=1 -q -f supabase/tests/fixtures/catalog.sql
  export DATABASE_URL="$DB_URL"
else
  # Local stack: the seed is empty, so load the test catalogue once (skipped if already there).
  if [[ "$(psql "$DATABASE_URL" -tAq -c "select count(*) from public.products")" == "0" ]]; then
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f supabase/tests/fixtures/catalog.sql
  fi
fi

# One file at a time: they share the database, and one's temporary rows get in another's way.
node --test --test-concurrency=1 supabase/tests/*.test.mjs
