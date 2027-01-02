#!/bin/bash
# Veritabanı ilk kez kurulurken bir kez çalışır. Uygulamanın rolü süper kullanıcı değildir.
set -eu
psql -v ON_ERROR_STOP=1 -v sifre="$APP_DB_PASSWORD" -U "$POSTGRES_USER" -d postgres <<'SQL'
CREATE ROLE gamejam_app LOGIN PASSWORD :'sifre';
CREATE DATABASE gamejam_prod OWNER gamejam_app;
SQL
