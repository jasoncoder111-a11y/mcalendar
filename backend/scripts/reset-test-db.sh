#!/usr/bin/env bash
# 테스트 DB를 비우고 모든 마이그레이션을 다시 적용한다(PR-23, PR-34).
# 접속 대상: 첫 번째 인자 또는 환경 변수 TEST_DATABASE_URL.
# 데이터베이스 이름이 _test로 끝나지 않으면 아무것도 하지 않고 종료한다(개발 DB 보호).
set -euo pipefail
export PGOPTIONS="${PGOPTIONS:-} -c client_min_messages=warning"

URL="${1:-${TEST_DATABASE_URL:-}}"
if [ -z "$URL" ]; then
  echo "접속 정보가 없습니다. TEST_DATABASE_URL을 설정하거나 인자로 주세요." >&2
  exit 1
fi

DB="$(psql "$URL" -X -At -v ON_ERROR_STOP=1 -c "SELECT current_database()")"
case "$DB" in
  *_test) ;;
  *)
    echo "거부: 데이터베이스 '$DB'의 이름이 _test로 끝나지 않습니다. 아무것도 지우지 않았습니다." >&2
    exit 1
    ;;
esac

psql "$URL" -X -q -v ON_ERROR_STOP=1 -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
"$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/migrate.sh" "$URL"
