#!/usr/bin/env bash
# 새 릴리스가 있으면 서버를 바꾼다. 상태 확인에 실패하면 이전 jar로 되돌린다. soebap-update.timer가 root로 실행한다.
# 손으로 실행: sudo systemctl start soebap-update && journalctl -u soebap-update -n 30
set -euo pipefail
umask 077

# 시험할 때만 바꾼다.
API=${SOEBAP_UPDATE_API:-https://api.github.com/repos/AYFG/soebap/releases/latest}
DOWNLOAD=${SOEBAP_UPDATE_DOWNLOAD:-https://github.com/AYFG/soebap/releases/download}
WAIT_SECONDS=${SOEBAP_UPDATE_WAIT_SECONDS:-300}
PROTO=${SOEBAP_UPDATE_PROTO:-=https}

JAR=/opt/soebap/soebap-server.jar
STATE=/var/lib/soebap-update
BACKUPS=/var/backups/soebap
KEEP_BACKUPS=5

log() { echo "$*"; }
fail() { log "실패: $*"; exit 1; }
setting() { sed -n "s/^$2=//p" "$1" | tail -n 1; }
sha() { sha256sum "$1" | cut -d ' ' -f 1; }

mkdir -p "$STATE" "$BACKUPS"
chmod 700 "$STATE" "$BACKUPS"
exec 9> "$STATE/lock"
flock -n 9 || fail "다른 업데이트가 실행 중입니다"

PORT=$(setting /etc/soebap/soebap.env SOEBAP_PORT)
PORT=${PORT:-8080}

healthy() { curl -fsS --max-time 5 "http://127.0.0.1:$PORT/actuator/health" 2> /dev/null | grep '"UP"' > /dev/null; }

wait_until_healthy() {
	local end=$((SECONDS + WAIT_SECONDS))
	while [ "$SECONDS" -lt "$end" ]; do
		healthy && return 0
		sleep 3
	done
	return 1
}

restore_old() {
	[ -f "$JAR.old" ] || fail "되돌릴 jar가 없습니다"
	install -m 644 "$JAR.old" "$JAR.new"
	mv -f "$JAR.new" "$JAR"
}

# 바꾸다가 전원이 나갔으면 어느 jar인지 확실하지 않다. 이전 jar로 되돌리고 처음부터 다시 한다.
if [ -f "$STATE/replacing" ]; then
	log "지난번 업데이트가 도중에 끊겼습니다. 이전 jar로 되돌립니다."
	systemctl stop soebap
	restore_old
	systemctl start soebap || true
	rm -f "$STATE/replacing" "$STATE/etag"
fi

rm -rf "$STATE"/work.* "$BACKUPS"/*.tmp
work=$(mktemp -d "$STATE/work.XXXXXX")
trap 'rm -rf "$work"' EXIT

# 1. 새 릴리스가 있는지 본다. 지난번과 같으면 GitHub이 304를 준다.
etag=()
[ ! -s "$STATE/etag" ] || etag=(-H "If-None-Match: $(cat "$STATE/etag")")
status=$(curl -sS --max-time 30 --retry 2 -o "$work/release.json" -D "$work/headers" -w '%{http_code}' \
	-H 'Accept: application/vnd.github+json' "${etag[@]}" "$API") || fail "GitHub에 연결하지 못했습니다"
[ "$status" != 304 ] || exit 0
[ "$status" = 200 ] || fail "릴리스를 확인하지 못했습니다 (HTTP $status)"
tag=$(grep -oE '"tag_name": *"server-[0-9]+"' "$work/release.json" | head -n 1 | grep -oE 'server-[0-9]+') ||
	fail "서버 릴리스가 아닙니다"
remember() { tr -d '\r' < "$work/headers" | sed -n 's/^[Ee][Tt][Aa][Gg]: //p' | tail -n 1 > "$STATE/etag"; }

# 2. 받아서 확인한다. 여기서 실패하면 서버는 그대로 둔다. 받지 못했으면 다음에 다시 받는다.
get() { curl -fsSL --proto "$PROTO" --max-time 600 --retry 2 -o "$work/$1" "$DOWNLOAD/$tag/$1"; }
get soebap-server.jar.sha256 || fail "$tag: SHA-256을 받지 못했습니다"
expected=$(grep -oE '^[0-9a-f]{64}' "$work/soebap-server.jar.sha256") || fail "$tag: SHA-256의 형식이 맞지 않습니다"
if [ -f "$JAR" ] && [ "$(sha "$JAR")" = "$expected" ]; then
	remember
	log "$tag: 이미 설치되어 있습니다"
	exit 0
fi
if [ -f "$STATE/rejected" ] && [ "$(cat "$STATE/rejected")" = "$expected" ]; then
	remember
	log "$tag: 전에 시작하지 못해 되돌린 버전이라 건너뜁니다"
	exit 0
fi
# 백업할 수 없으면 서버를 멈추기 전에 끝낸다.
MYSQL_PWD=$(setting /etc/soebap/db-root.env ROOT_PASSWORD)
export MYSQL_PWD
docker exec -e MYSQL_PWD soebap-db mariadb -uroot -e 'select 1' > /dev/null 2>&1 || fail "$tag: DB에 접속하지 못했습니다"
get soebap-server.jar || fail "$tag: jar를 받지 못했습니다"
if [ "$(sha "$work/soebap-server.jar")" != "$expected" ]; then
	# 잘못 올린 릴리스다. 5분마다 다시 받지 않고 다음 릴리스를 기다린다.
	remember
	fail "$tag: jar의 SHA-256이 다릅니다. 바꾸지 않습니다"
fi
log "$tag: 받았습니다"

# 3. DB를 남긴다. 서버를 먼저 멈춰야 백업한 뒤에 들어온 기록이 없다.
[ ! -f "$JAR" ] || install -m 644 "$JAR" "$JAR.old"
install -m 644 "$work/soebap-server.jar" "$JAR.new"
sync
touch "$STATE/replacing"
systemctl stop soebap
backup="$BACKUPS/$(date +%Y%m%d-%H%M%S)-before-$tag.sql.gz"
if ! docker exec -e MYSQL_PWD soebap-db mariadb-dump -uroot --single-transaction soebap | gzip > "$backup.tmp"; then
	rm -f "$backup.tmp" "$JAR.new"
	systemctl start soebap
	rm -f "$STATE/replacing"
	fail "$tag: DB를 백업하지 못해 바꾸지 않습니다"
fi
unset MYSQL_PWD
mv "$backup.tmp" "$backup"
find "$BACKUPS" -name '*.sql.gz' | sort -r | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm -f --

# 4. 바꾸고 시작한다.
mv -f "$JAR.new" "$JAR"
systemctl start soebap || true
if wait_until_healthy; then
	rm -f "$STATE/replacing" "$STATE/rejected"
	remember
	log "$tag: 바꿨습니다. 백업: $backup"
	exit 0
fi

# 5. 되돌린다. 같은 버전을 5분마다 다시 시도하지 않게 적어 둔다.
log "$tag: ${WAIT_SECONDS}초 안에 시작하지 못했습니다. 이전 jar로 되돌립니다"
echo "$expected" > "$STATE/rejected"
systemctl stop soebap
restore_old
systemctl reset-failed soebap || true
systemctl start soebap || true
rm -f "$STATE/replacing"
remember
wait_until_healthy || fail "이전 jar도 시작하지 못했습니다. journalctl -u soebap 과 백업 $backup 을 확인하세요"
fail "$tag: 이전 jar로 되돌렸습니다. 서버는 정상입니다"
