#!/bin/sh
# 조회만 할 수 있는 DB 계정을 만든다. Claude용 통계는 이 계정으로 읽으므로, 조회문에 실수가 있어도 기록을 바꿀 수 없다.
# MariaDB 이미지가 DB를 처음 만들 때 한 번 실행한다.
set -eu
mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" <<SQL
CREATE USER '$SOEBAP_DB_READ_USERNAME'@'%' IDENTIFIED BY '$SOEBAP_DB_READ_PASSWORD';
GRANT SELECT ON \`$MARIADB_DATABASE\`.* TO '$SOEBAP_DB_READ_USERNAME'@'%';
SQL
