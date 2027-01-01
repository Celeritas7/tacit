#!/usr/bin/env bash
# Proves one account cannot touch another's entries. Uses a throwaway local Postgres
# that copies the live table and policy shape; it never connects to Supabase.
# Needs PostgreSQL 15+ server tools. Run: bash tests/access.sh
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
bin=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)
[ -n "$bin" ] && PATH="$bin:$PATH"
dir=$(mktemp -d)
run=()
if [ "$(id -u)" = 0 ]; then chown postgres "$dir"; run=(runuser -u postgres -- env "PATH=$PATH"); fi
trap '"${run[@]}" pg_ctl -D "$dir/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
cd /
"${run[@]}" initdb -D "$dir/db" -U postgres -A trust >/dev/null
"${run[@]}" pg_ctl -D "$dir/db" -o "-k $dir -c listen_addresses=''" -l "$dir/log" -w start >/dev/null
sql() { "${run[@]}" psql -h "$dir" -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
sql < "$here/tests/setup.sql"
sql < "$here/sql/01-log-fields.sql" >/dev/null
sql < "$here/sql/01-log-fields.sql" >/dev/null   # safe to run twice
sql < "$here/tests/access.sql"
