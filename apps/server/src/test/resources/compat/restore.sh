#!/bin/sh
# 이전 버전의 DB를 둘 만든다. 하나는 서버가 마이그레이션하고, 하나는 비교할 원본으로 둔다.
set -eu
sql() { mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" "$@"; }
sql "$MARIADB_DATABASE" < /old.sql
sql -e "create database before_upgrade character set utf8mb4; grant select on before_upgrade.* to '$MARIADB_USER'@'%'"
sql before_upgrade < /old.sql
