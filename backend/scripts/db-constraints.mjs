// DB 제약 검증 러너 (DB-04~DB-07, PR-23, PR-28)
// 1) TEST_DATABASE_URL이 _test로 끝나고 DATABASE_URL과 다른지 확인한다(개발 DB 보호).
// 2) DB-03 스크립트(reset-test-db.sh)로 테스트 DB 스키마를 새로 만든다.
// 3) tests/db/*.constraints.sql을 psql로 하나씩 실행하고 NOTICE의 PASS/FAIL을 집계한다.
//    각 SQL 파일은 트랜잭션 안에서 검증하고 마지막에 ROLLBACK한다.
// 사용: backend/에서 `npm run test:db` 또는 `node scripts/db-constraints.mjs [파일 이름...]`
// 접속 정보(비밀번호 포함)는 출력하지 않는다.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const BACKEND = fileURLToPath(new URL('..', import.meta.url));
for (const p of ['.env', '../.env']) {
  try { process.loadEnvFile(path.join(BACKEND, p)); } catch { /* 없으면 건너뛴다 */ }
}

const FILES = ['auth.constraints.sql', 'schedule.constraints.sql', 'share.constraints.sql'];
const selected = process.argv.slice(2).length ? process.argv.slice(2) : FILES;

function fail(message) {
  console.error(message);
  process.exit(1);
}

const url = process.env.TEST_DATABASE_URL;
if (!url) fail('TEST_DATABASE_URL이 없습니다');
if (url === process.env.DATABASE_URL) fail('거부: 테스트 DB가 개발 DB와 같습니다');
if (!/_test(\?.*)?$/.test(url)) fail('거부: 테스트 DB 이름은 _test로 끝나야 합니다');

const pgBin = 'C:/Program Files/PostgreSQL/17/bin';
const env = {
  ...process.env,
  PATH: existsSync(pgBin) ? `${pgBin}${path.delimiter}${process.env.PATH}` : process.env.PATH,
};

// 테스트 DB 초기화(DB-03). 스크립트도 _test로 끝나지 않는 DB를 거부한다
const reset = spawnSync('bash', [path.join(BACKEND, 'scripts/reset-test-db.sh'), url], { env, encoding: 'utf8' });
if (reset.status !== 0) fail(`테스트 DB 초기화 실패: ${reset.stderr || reset.error}`);
console.log('테스트 DB 초기화 완료(reset-test-db.sh)\n');

let totalPass = 0;
let totalFail = 0;
let errors = 0;
for (const file of selected) {
  const filePath = path.join(BACKEND, 'tests/db', file);
  const run = spawnSync('psql', [url, '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-f', filePath], { env, encoding: 'utf8' });
  const lines = `${run.stdout}\n${run.stderr}`.split(/\r?\n/);
  let pass = 0;
  let failed = 0;
  console.log(`== ${file}`);
  for (const line of lines) {
    // 서버 로캘에 따라 'NOTICE:' 또는 '알림:'으로 나오므로 접두어는 보지 않는다
    const m = line.match(/:\s+(PASS|FAIL) \| (.*)$/);
    if (m) {
      if (m[1] === 'PASS') pass += 1; else failed += 1;
      console.log(`  ${m[1]}  ${m[2]}`);
    }
  }
  const other = lines.filter((l) => l.trim() && !/(PASS|FAIL|SUMMARY) \| /.test(l) && !/검증 실패/.test(l));
  if ((run.status !== 0 && failed === 0) || pass + failed === 0) {
    errors += 1;
    console.log(`  ERROR psql 종료 코드 ${run.status}, 검증 결과 없음: ${other.join(' ') || run.error || ''}`);
  }
  console.log(`  -> PASS ${pass}, FAIL ${failed}\n`);
  totalPass += pass;
  totalFail += failed;
}

console.log(`합계: PASS ${totalPass}, FAIL ${totalFail}${errors ? `, 실행 오류 ${errors}` : ''}`);
process.exit(totalFail > 0 || errors > 0 ? 1 : 0);
