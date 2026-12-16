#!/usr/bin/env bash
# migrations/*.sql을 파일 이름순으로 적용한다(PR-34). 이미 적용한 파일은 건너뛴다.
# 접속 대상: 첫 번째 인자 또는 환경 변수 DATABASE_URL. psql이 PATH에 있어야 한다.
set -euo pipefail
export PGOPTIONS="${PGOPTIONS:-} -c client_min_messages=warning"

URL="${1:-${DATABASE_URL:-}}"
if [ -z "$URL" ]; then
  echo "접속 정보가 없습니다. DATABASE_URL을 설정하거나 인자로 주세요." >&2
  exit 1
fi

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../migrations" && pwd)"
PSQL=(psql "$URL" -X -q -v ON_ERROR_STOP=1)

"${PSQL[@]}" -c "CREATE TABLE IF NOT EXISTS schema_migrations (
  filename   text        NOT NULL PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
)"

applied=0
for f in "$DIR"/*.sql; do
  [ -e "$f" ] || continue
  name="$(basename "$f")"
  done_count="$("${PSQL[@]}" -At -c "SELECT count(*) FROM schema_migrations WHERE filename = '$name'")"
  if [ "$done_count" != "0" ]; then
    echo "건너뜀: $name"
    continue
  fi
  echo "적용: $name"
  "${PSQL[@]}" -f "$f"
  "${PSQL[@]}" -c "INSERT INTO schema_migrations (filename) VALUES ('$name')"
  applied=$((applied + 1))
done
echo "완료: ${applied}개 적용"
