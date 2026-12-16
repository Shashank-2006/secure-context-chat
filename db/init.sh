#!/bin/sh
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v sales_pwd="$SALES_A_DB_PASSWORD" \
  -v support_pwd="$SUPPORT_A_DB_PASSWORD" \
  -v admin_pwd="$ADMIN_B_DB_PASSWORD" \
  -v cleanup_pwd="$CLEANUP_DB_PASSWORD" <<'SQL'
CREATE ROLE sales_a LOGIN PASSWORD :'sales_pwd';
CREATE ROLE support_a LOGIN PASSWORD :'support_pwd';
CREATE ROLE admin_b LOGIN PASSWORD :'admin_pwd';
CREATE ROLE cleanup_role LOGIN PASSWORD :'cleanup_pwd';
SQL
