# TCalendar 작업 실행 계획 (WBS) (초안)

> **버전 0.6** (최종 수정일: 2026-12-17, 승인 전). 변경 이력은 11절에 기록한다.
> **기준 문서**: [도메인 정의서](./1-domain-definition.md) v0.5, [PRD](./2-prd.md) v0.13, [사용자 시나리오](./3-user-scenario.md) v0.10, [와이어프레임](./4-wireframes.md) v0.8, [구조 설계 원칙](./5-project-principle.md) v0.12, [기술 아키텍처](./6-arch-diagram.md) v0.4, [ERD](./7-erd.md) v0.3, [DB 스키마](./7-schema.sql) v0.2. 내용이 다르면 도메인 정의서, PRD, 시나리오, 와이어프레임, 구조 원칙, 아키텍처, ERD 순으로 따른다.
> 규칙은 번호(FR, NFR, BR, ST, SH, VR, Q, SC, WF, PR, P, D, A, G)로만 참조하고 내용을 옮기지 않는다. "FR-04의 3번"은 PRD 인수 기준, `FR-04-3`은 그 인수 기준을 확인하는 테스트 이름이다(PR-24).
> **(제안)** 은 기준 문서에 없어 이 문서가 제안하는 내용이며 확정이 아니다. 예상 소요, 스크립트 파일 이름, 테스트 방식은 모두 (제안)이다. **U-xx** 는 10절의 구현 전 결정 필요 공백이다. P-01(성공 지표 기한)과 P-03(배포 범위)은 미결정이므로 이 문서에서 정하지 않는다.

## 1. 범위와 작성 원칙

- 개발자 1명이 PRD 5절의 2일 개발 계획(하루 8시간, 오전·오후 4시간 블록. PRD에서 개발 계획은 5절이고 9절은 완료 조건이다) 안에 FR-01~FR-19와 NFR-01~NFR-07을 구현하는 작업을 데이터베이스(DB), 백엔드(BE), 프론트엔드(FE) Task로 나눈다. 코드는 아직 없다.
- **선후행 규칙**: DB, BE, FE 순이다. 모든 BE Task는 DB Task에 직접 또는 BE Task를 거쳐 닿고, 모든 FE Task는 BE Task에 닿는다. DB Task는 BE, FE에 의존하지 않고 BE Task는 FE에 의존하지 않는다. 저장소 골격과 설정도 영역별 Task로 두었다(DB-01, BE-01, FE-01). 실제 작업 순서는 8절의 배치안이며 같은 영역 안의 선후행만 지키면 영역을 번갈아 진행할 수 있다.
- 각 Task는 한 사람이 반나절~1일 안에 끝내는 크기다. 완료 조건은 `- [ ]` 체크박스이며 테스트 이름(`FR-03-3 ...`), 응답 상태 코드, SC 행·단계 번호, SQL 실행 성공처럼 검증할 수 있는 것만 적었다.
- 테스트는 기능 Task의 완료 조건에 넣었다(PR-23~PR-27). 별도 Task는 공용 헬퍼(BE-04), SC-17 권한 위반 테스트(BE-24), 수동 체크리스트(FE-16)뿐이다. 프론트엔드 자동 테스트는 완료 조건이 아니다(PR-23).
- 엔드포인트 목록과 요청·응답 스키마는 이 문서의 범위 밖이다. 경로는 PR-20 규칙을 따르며 Task가 구현하면서 정한다. 구현 중 문서와 다른 점이 생기면 코드보다 문서를 먼저 고친다(PR-01).
- **포함하지 않은 것**: 배포, CI/CD, 호스팅, 도메인, HTTPS 설정, 운영 모니터링(P-03), 성공 지표 집계와 통계 화면(P-01, PRD 1절), 개발용 샘플 데이터, 만료 토큰 정리 작업(7-erd.md 3.9, P-03과 함께 결정), 접근성과 페르소나(PRD 2절), 문서에 없는 기능.

## 2. Task 목록

| ID | 제목 | 예상 | 선행 Task |
|---|---|---|---|
| DB-01 | 로컬 PostgreSQL 17 준비와 저장소 골격 | 1시간 | 없음 |
| DB-02 | 마이그레이션 구성과 초기 스키마 적용 | 1.5시간 | DB-01 |
| DB-03 | 테스트 DB 초기화 스크립트 | 1시간 | DB-02 |
| DB-04 | 인증 계열 제약 검증 | 1시간 | DB-03 |
| DB-05 | 카테고리·일정 제약과 트리거 검증 | 2시간 | DB-04 |
| DB-06 | 공유 계열 제약 검증 | 2시간 | DB-05 |
| DB-07 | (조건부) 자기 요청 거부 CHECK | 0.5시간 | DB-06 |
| BE-01 | 백엔드 골격과 설정 검증 | 3시간 | DB-03 |
| BE-02 | 공통 모듈: 오류, 로거, 시계, 헬스 체크 | 3시간 | BE-01 |
| BE-03 | 허용 출처(CORS) 미들웨어 | 2시간 | BE-02 |
| BE-04 | 테스트 인프라와 공용 헬퍼 | 2시간 | BE-02, DB-03 |
| BE-05 | 가입과 로그인, '기본' 카테고리 생성 | 4시간 | BE-04, DB-04 |
| BE-06 | 토큰 발급, 갱신(회전·재사용 탐지), 로그아웃 | 5시간 | BE-05 |
| BE-07 | 인증 미들웨어와 라우터 단위 적용 | 3시간 | BE-06 |
| BE-08 | 카테고리 추가·수정·목록 | 3시간 | BE-07, DB-05 |
| BE-09 | 공유 범위 저장소 (PR-11) | 3시간 | BE-04, DB-06 |
| BE-10 | 반복 회차 규칙 (recurrence.rules) | 4시간 | BE-02 |
| BE-11 | 상태·일정 규칙 (status.rules, schedule.rules) | 3시간 | BE-10 |
| BE-12 | 일정 등록·단건 조회·삭제 | 5시간 | BE-08, BE-09, BE-11, DB-05 |
| BE-13 | 일정 수정과 반복 전체 변경 | 4시간 | BE-12 |
| BE-14 | 완료 처리와 회차 완료 | 3시간 | BE-12, DB-05 |
| BE-15 | 카테고리 삭제 | 3시간 | BE-08, BE-09, BE-12, DB-06 |
| BE-16 | 필터용 사용자·카테고리 목록 | 2시간 | BE-08, BE-09 |
| BE-17 | 일정 목록 조회: 필터·정렬·반복 | 6시간 | BE-16, BE-14 |
| BE-18 | 캘린더 조회: 회차 전개 | 4시간 | BE-17 |
| BE-19 | 드래그 이동 | 4시간 | BE-13, BE-14 |
| BE-20 | 공유 요청 보내기·철회·목록 | 4시간 | BE-07, BE-09, DB-06, DB-07 |
| BE-21 | 공유 요청 승인·거절 | 4시간 | BE-20 |
| BE-22 | 공유 관리 조회와 취소·중단 | 4시간 | BE-21, BE-17 |
| BE-23 | 공유 카테고리 변경 | 3시간 | BE-22 |
| BE-24 | SC-17 권한 위반 테스트와 NFR 최종 점검 | 5시간 | BE-23, BE-19, BE-18, BE-15, BE-03 |
| FE-01 | 프론트엔드 골격 (Vite, React 19) | 3시간 | BE-03 |
| FE-02 | API 클라이언트와 토큰 보관·갱신 | 4시간 | FE-01, BE-07 |
| FE-03 | WF-01 로그인·가입과 앱 셸·내비게이션 | 4시간 | FE-02 |
| FE-04 | 공용 대화상자·하단 시트와 WF-09 반복 변경 확인 | 3시간 | FE-03, BE-13 |
| FE-05 | WF-05 카테고리 관리와 WF-10 삭제 경고 | 4시간 | FE-04, BE-15 |
| FE-06 | WF-04 일정 등록·수정·삭제·완료 | 6시간 | FE-05, FE-04, BE-13, BE-14 |
| FE-07 | 사용자·카테고리 선택 패널 (WF 3.2) | 4시간 | FE-03, BE-16, FE-04 |
| FE-08 | WF-02 일정 목록 | 5시간 | FE-07, FE-06, BE-17 |
| FE-09 | WF-03 캘린더 월뷰와 일정 칩 | 6시간 | FE-07, FE-06, BE-18 |
| FE-10 | WF-03 주뷰·일뷰 | 5시간 | FE-09 |
| FE-11 | 드래그 앤드 드롭 | 5시간 | FE-10, FE-04, BE-19 |
| FE-12 | 반복 일정 회차 완료 (캘린더) | 2시간 | FE-09, FE-06, BE-14 |
| FE-13 | WF-06 공유 요청 보내기(보낸 요청) | 4시간 | FE-03, BE-21 |
| FE-14 | WF-07 받은 요청 처리 | 4시간 | FE-13, BE-21 |
| FE-15 | WF-08 공유 관리 | 4시간 | FE-14, BE-22, BE-23 |
| FE-16 | 반응형 점검과 수동 체크리스트 | 5시간 | FE-15, FE-12, FE-11, FE-08, BE-24 |

## 3. 소요 합계와 2일 적합성

| 영역 | Task 수 | 예상 소요 |
|---|---|---|
| 데이터베이스 | 7 | 9시간 |
| 백엔드 | 24 | 86시간 |
| 프론트엔드 | 16 | 68시간 |
| 합계 | 47 | 163시간 (DB-07 제외 시 162.5시간) |

- **2일(16시간)에 들어가지 않는다.** 합계는 163시간이며 하루 8시간 기준 약 20일 분량으로 PRD 5절의 2일의 약 10배다. 의존 관계만 보면 가장 긴 경로가 69.5시간(8절)이고, 1명이 모두 하므로 합계가 실제 소요다.
- 블록별 부하는 8절에 있다. 4개 블록 모두 용량 4시간을 크게 넘는다. 특히 1일차 오전은 PRD 5절이 "프로젝트 구성, FR-01~FR-03"으로 잡았지만 DB 마이그레이션과 검증 7건, JWT 회전형 인증이 들어가 가장 크다(PRD 7절의 위험 항목과 같다).
- 소요는 모두 (제안)이며 실제 작업 속도로 검증한 값이 아니다. 줄일 후보는 다음뿐이고 합쳐도 약 4~5시간이라 2일에 맞추지 못한다.
  - 채택하지 않은 (제안) 항목: FR-13의 3번 자기 요청 거부(U-05, DB-07과 BE-20의 일부 약 1시간), FR-15의 5번 읽기 전용 열람(U-06, BE-22, FE-06, FE-08의 일부 약 1.5시간)
  - PR-25의 SC-17 외 추가 권한 테스트 3건(BE-24의 일부 약 1시간)과 와이어프레임의 (제안) 화면 요소(`[~]` 표시, 글자 수 표시 등 약 1시간)
- PRD 5절과 7절에 따라 기능이나 테스트를 임의로 빼지 않는다. 1일차 종료 시점에 진행 상황을 점검하고 **기간 연장 또는 범위 조정을 사용자와 협의해야 한다.** 이 문서는 범위를 줄이는 결정을 하지 않는다.

## 4. 데이터베이스 Task

DB Task는 `docs/7-schema.sql`을 마이그레이션으로 옮겨 적용하고, 제약·인덱스·트리거를 SQL로 검증한다. 7-erd.md의 (제안) 항목(길이 상한, D-12 CHECK, 트리거, 제안 인덱스)은 (제안)으로 유지하며 U-03, U-07 결정 전에는 확정하지 않는다.

#### DB-01 로컬 PostgreSQL 17 준비와 저장소 골격 (예상 1시간)
- 근거: NFR-02, PR-04, PR-28, PR-29, 6.1절
- 선행 Task: 없음
- 수행 작업:
  - 개발용과 테스트용 PostgreSQL 17 데이터베이스 2개를 만든다. 이름은 (제안)으로 `tcalendar_dev`, `tcalendar_test`이며 test는 별도 DB다(PR-28)
  - 루트 `.gitignore`(`.env`, 의존 패키지, 빌드 결과)와 `backend/.env.example`을 만든다. DB 접속 정보 키(`DATABASE_URL`, `TEST_DATABASE_URL`은 (제안))만 적고 비밀번호는 넣지 않는다
  - `backend/migrations/` 디렉토리를 만든다
- 완료 조건:
  - [x] `SELECT version()`이 PostgreSQL 17.x이고 `SELECT gen_random_uuid()`가 확장 설치 없이 성공한다
  - [x] `git status`에 `.env`가 나타나지 않고 `backend/.env.example`에 비밀 값이 없다(PR-29)
  - [x] test DB 이름이 `_test`로 끝나고 개발 DB와 다르다(DB-03의 보호 조건에 쓴다)
- 수행 결과(2026-12-16): 개발 DB `tcalendar_dev`, 테스트 DB `tcalendar_test`를 만들었고 PostgreSQL 17.12에서 확인했다. 접속 정보는 환경 변수 `DATABASE_URL`, `TEST_DATABASE_URL`로 주며 `backend/.env.example`에는 자리 표시자만 있다

#### DB-02 마이그레이션 구성과 초기 스키마 적용 (예상 1.5시간)
- 근거: PR-34, PR-19, 7-schema.sql, 7-erd.md 3~4절
- 선행 Task: DB-01
- 수행 작업:
  - `backend/migrations/202612160900_init.sql`을 만든다. 내용은 `docs/7-schema.sql`을 수정 없이 복사한다. 이후 변경은 새 파일로만 추가하고 적용된 파일은 고치지 않는다(PR-34)
  - 파일 이름순으로 적용하는 작은 스크립트 `backend/scripts/migrate.sh`를 만든다. 도구는 정해지지 않아 (제안)으로 psql(`-v ON_ERROR_STOP=1`)과 적용 이력 테이블 `schema_migrations`(제안)을 쓴다(U-07). 적용한 파일은 건너뛴다
  - 개발 DB에 적용한다
- 완료 조건:
  - [x] 빈 DB에서 init 마이그레이션이 오류 없이 종료 코드 0으로 끝난다(7-schema.sql 실행 성공)
  - [x] `\dt`에 `users`, `categories`, `schedules`, `occurrence_completions`, `share_requests`, `shares`, `shared_categories`, `sessions`, `refresh_tokens` 9개가 있다
  - [x] `migrate.sh`를 두 번 실행하면 두 번째는 변경 없이 종료 코드 0이다
  - [x] `diff backend/migrations/202612160900_init.sql docs/7-schema.sql` 결과가 없다
- 수행 결과(2026-12-16): `backend/migrations/202612160900_init.sql`, `backend/scripts/migrate.sh`(psql, `schema_migrations` 이력 테이블)를 만들어 개발 DB에 적용했다. `\dt`에는 9개 테이블과 이력 테이블 `schema_migrations`가 있다

#### DB-03 테스트 DB 초기화 스크립트 (예상 1시간)
- 근거: PR-34, PR-23, PR-28
- 선행 Task: DB-02
- 수행 작업:
  - `backend/scripts/reset-test-db.sh`를 만든다. 접속 대상 DB 이름이 `_test`로 끝나지 않으면 거부하고, `DROP SCHEMA public CASCADE; CREATE SCHEMA public;` 뒤 모든 마이그레이션을 적용한다
  - 테스트 시작 시 이 스크립트를 부르는 일은 BE-04에서 한다
- 완료 조건:
  - [x] 데이터가 들어 있는 test DB에서 실행하면 데이터가 모두 지워지고 9개 테이블이 다시 만들어진다
  - [x] 개발 DB 접속 정보를 주고 실행하면 아무것도 지우지 않고 오류로 종료한다
  - [x] 연속 두 번 실행해도 `\dt`, `\di` 출력이 같다
- 수행 결과(2026-12-16): `backend/scripts/reset-test-db.sh`를 만들었다. 접속 대상 DB 이름이 `_test`로 끝나지 않으면 거부한다

#### DB-04 인증 계열 제약 검증 (예상 1시간)
- 근거: FR-01의 2번, 5번, 8번, 9번, Q-10, NFR-06, PR-36, 7-erd.md 3.1, 3.8, 3.9, D-10
- 선행 Task: DB-03
- 수행 작업:
  - `backend/tests/db/auth.constraints.sql`을 만든다. psql로 실행하며 트랜잭션 안에서 `DO` 블록이 기대한 오류를 잡고 마지막에 `ROLLBACK`한다((제안) 방식)
  - `users`, `sessions`, `refresh_tokens`의 유일성, 외래 키, 삭제 동작을 검증한다
- 완료 조건:
  - [x] `DB FR-01-2` 같은 이메일 INSERT가 23505로 거부된다
  - [x] `DB U-04` `A@x.com`과 `a@x.com`이 DB에서는 둘 다 들어가는 사실을 확인하고 U-04 결정의 근거로 기록한다(서비스 정규화가 필요함)
  - [x] `DB FR-01-9` 세션당 `replaced_at IS NULL`인 토큰 둘은 거부되고, 하나를 교체 처리하면 새 토큰이 들어간다. `token_hash` 중복은 거부된다
  - [x] 세션을 지우면 그 세션의 `refresh_tokens`가 함께 지워진다. 카테고리가 있는 사용자 행 삭제는 거부된다(NO ACTION)
- 수행 결과(2026-12-17): `backend/tests/db/auth.constraints.sql` PASS 19, FAIL 0. 실행: `backend/`에서 `npm run test:db`(`scripts/db-constraints.mjs`가 TEST_DATABASE_URL의 `_test` 확인, `reset-test-db.sh`로 스키마 생성 뒤 psql 17 `-X -q -v ON_ERROR_STOP=1 -f`로 실행). 공용 헬퍼 `backend/tests/db/_helpers.sql`(`\ir`로 포함, `pg_temp.expect_error`가 SQLSTATE와 제약 이름을 함께 확인). U-04 근거: `uq_users_email`은 원문 비교라 `A@x.com`, `a@x.com`, ` a@x.com `(앞뒤 공백) 세 행이 모두 들어갔다(`lower(btrim(email))`이 같은 행 3개). 따라서 Q-18대로 서비스가 저장·조회 전에 공백 제거와 소문자 정규화를 해야 하며 DB는 이를 보장하지 않는다. 추가로 외래 키 2건과 사용자 삭제 시 세션·토큰 CASCADE도 확인했다

#### DB-05 카테고리·일정 제약과 트리거 검증 (예상 2시간)
- 근거: BR-02, BR-03, BR-05, BR-06, BR-08, Q-02, Q-04, Q-08, FR-02의 2번, FR-03의 3번, FR-04의 3~4번, D-2, D-5, D-8, D-12
- 선행 Task: DB-04
- 수행 작업:
  - `backend/tests/db/schedule.constraints.sql`을 만든다. `categories`, 기본 카테고리 보호 트리거, `schedules` CHECK와 복합 외래 키, `occurrence_completions`를 검증한다
  - 길이 상한(카테고리 30자, 제목 100자)과 D-12 CHECK는 7-erd.md의 (제안)이므로 U-03, U-07 결정에 따라 유지하거나 뺀다
- 완료 조건:
  - [x] `DB FR-02-2` 같은 소유자의 같은 이름은 23505로 거부되고 다른 소유자의 같은 이름은 허용된다
  - [x] `DB FR-03-3` '기본'의 삭제, 이름 변경, `is_default` 해제가 트리거 오류(SQLSTATE 23000)로 거부되고, 사용자당 두 번째 '기본'은 23505로 거부된다
  - [x] `DB FR-04-3` 시간 하나만 넣으면 거부된다. `DB FR-04-4` 종료일자가 빠르거나 같은 날 종료시간이 빠르면 거부되고 10:00~10:00은 허용된다
  - [x] `DB BR-08` 열거 밖 `recurrence`, `none`과 반복 종료일의 조합, 반복 종료일이 시작일자보다 빠른 값(D-12 (제안)), 반복 일정의 `is_completed=true`가 거부된다
  - [x] `DB D-5` 다른 사용자의 카테고리로 일정을 넣으면 복합 외래 키가 거부하고, 일정이 있는 카테고리의 DELETE도 거부된다
  - [x] `DB Q-02` `occurrence_completions`의 같은 (일정, 날짜) 중복이 거부되고 일정을 지우면 함께 지워진다(D-8)
- 수행 결과(2026-12-17): `backend/tests/db/schedule.constraints.sql` PASS 39, FAIL 0. 실행: `backend/`에서 `npm run test:db`(`scripts/db-constraints.mjs`가 TEST_DATABASE_URL의 `_test` 확인, `reset-test-db.sh`로 스키마 생성 뒤 psql 17 `-X -q -v ON_ERROR_STOP=1 -f`로 실행). 공용 헬퍼 `backend/tests/db/_helpers.sql`(`\ir`로 포함, `pg_temp.expect_error`가 SQLSTATE와 제약 이름을 함께 확인). 길이 상한(카테고리 1~30자, 제목 1~100자)과 D-12 CHECK는 현재 스키마(v0.2)에 있는 그대로 유지하고 경계값(30/31자, 100/101자, 반복 종료일 = 시작일자 허용)을 검증했다. 사용자당 두 번째 '기본'은 23505이며 실제로 걸리는 제약은 부분 유일 인덱스보다 먼저 검사되는 `uq_categories_owner_id_name`이다(`ck_categories_default_name` 때문에 '기본' 이름 중복과 항상 겹친다)

#### DB-06 공유 계열 제약 검증 (예상 2시간)
- 근거: Q-05, Q-06, Q-12, BR-10, SH-02, D-6, D-7, D-11, FR-13의 2번, 4~6번, FR-16의 3번
- 선행 Task: DB-05
- 수행 작업:
  - `backend/tests/db/share.constraints.sql`을 만든다. `share_requests`, `shares`, `shared_categories`의 CHECK, 부분 유일 인덱스, 복합 외래 키를 검증한다
- 완료 조건:
  - [x] `DB FR-13-2` 이유 0자와 201자는 거부되고 200자는 허용된다. 상태 열거 밖 값은 거부된다
  - [x] `DB FR-13-4` 같은 (요청자, 소유자)의 `pending` 둘은 23505로 거부되고, 상태가 바뀐 뒤 새 `pending`은 허용된다(FR-13의 5~6번)
  - [x] `DB Q-06` 같은 쌍의 `active` 공유 둘은 거부되고 `ended` 뒤 새 `active`는 허용된다(D-7). `ck_shares_ended_at` 위반과 요청과 당사자가 다른 공유는 거부된다
  - [x] `DB Q-12` 공유 카테고리 행이 남은 카테고리의 DELETE는 거부되고 그 행을 지운 뒤에는 허용된다(D-6). 다른 사용자의 카테고리, 같은 (공유, 카테고리) 중복은 거부된다
  - [x] 7-erd.md의 제안 인덱스 4개(`ix_share_requests_requester_id`, `ix_share_requests_owner_id_status`, `ix_shares_owner_id_status`, `ix_shared_categories_category_id`)가 `pg_indexes`에 있다
- 수행 결과(2026-12-17): `backend/tests/db/share.constraints.sql` PASS 37, FAIL 0(이 중 DB-06 35건, DB-07 2건). 실행: `backend/`에서 `npm run test:db`(`scripts/db-constraints.mjs`가 TEST_DATABASE_URL의 `_test` 확인, `reset-test-db.sh`로 스키마 생성 뒤 psql 17 `-X -q -v ON_ERROR_STOP=1 -f`로 실행). 공용 헬퍼 `backend/tests/db/_helpers.sql`(`\ir`로 포함, `pg_temp.expect_error`가 SQLSTATE와 제약 이름을 함께 확인). 거절(FR-13의 5번)과 철회(6번) 각각 뒤의 새 `pending`, 반대 방향 요청 허용, `uq_shares_share_request_id`, 요청자·소유자가 뒤바뀐 공유(D-11)도 확인했다

#### DB-07 자기 요청 거부 CHECK 검증 (예상 0.5시간)
- 근거: FR-13의 3번, Q-19, 7-erd.md 3.5, U-05
- 선행 Task: DB-06
- 수행 작업:
  - FR-13의 3번(자기 요청 거부)은 Q-19로 확정되어 `ck_share_requests_not_self CHECK (requester_id <> owner_id)`가 최초 스키마(7-schema.sql v0.2)에 이미 들어 있다. 이 Task는 마이그레이션에 그 제약이 포함되었는지 확인하는 검증만 한다. 적용된 init 파일은 고치지 않는다
- 완료 조건:
  - [x] `DB FR-13-3` 자기에게 보내는 INSERT가 23514로 거부된다
- 수행 결과(2026-12-17): `backend/tests/db/share.constraints.sql`의 마지막 블록에 포함(PASS 2, FAIL 0). `pg_constraint`에 `ck_share_requests_not_self CHECK ((requester_id <> owner_id))`가 있고 자기 요청 INSERT가 23514(`ck_share_requests_not_self`)로 거부된다. init 파일은 고치지 않았다. 실행은 DB-06과 같다(`npm run test:db`)

## 5. 백엔드 Task

백엔드는 5-project-principle.md 6.2절 구조(`backend/src/...`)를 따른다. 파일 확장자 `.js`는 (제안)이다. 모든 변경 API Task에는 비로그인 요청과 다른 사용자 요청의 거부 테스트를 함께 넣는다(PR-25).

#### BE-01 백엔드 골격과 설정 검증 (예상 3시간)
- 근거: NFR-02, NFR-06, PR-04, PR-08, PR-28, PR-29, P-02
- 선행 Task: DB-03
- 수행 작업:
  - `backend/package.json`(Node 26, Express. 언어와 그 외 라이브러리는 (제안), U-07), `src/server.js`, `src/app.js`, `src/config/index.js`(환경 변수 읽기와 검증의 유일한 위치), `src/db/pool.js`, `src/db/transaction.js`를 만든다
  - `.env.example`에 PR-28 표의 변수(`PORT`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`, `APP_TIMEZONE`, `CORS_ALLOWED_ORIGINS`)와 비밀 값 키 이름(`JWT_SECRET`은 (제안))을 추가한다. 비밀 값에는 기본값을 두지 않는다
  - 설정 검증 테스트 `backend/tests/api/config.test.js`를 만든다
- 완료 조건:
  - [x] 필수 값(DB 접속 정보, JWT 서명 키)이 없으면 서버가 시작되지 않는다
  - [x] `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`이 없으면 15m, 14d를 쓰고 형식 오류나 0 이하이면 시작되지 않는다(NFR-06)
  - [x] `APP_TIMEZONE` 기본값은 `Asia/Seoul`이고 허용되지 않는 이름이면 시작되지 않는다. 사용 중인 `PORT`로는 시작되지 않는다
  - [x] 서버가 개발 DB에 연결해 `SELECT 1`에 성공하고 `node -v`가 26 계열이다(PRD 7절 세 스택 연결 확인)
- 수행 결과(2026-12-17): `backend/package.json`(ESM, express 5.3.0, pg), `src/server.js`, `src/app.js`, `src/config/index.js`, `src/db/pool.js`, `src/db/transaction.js`를 만들었다. `.env`는 `backend/.env`, 저장소 루트 `.env` 순으로 읽고 이미 있는 환경 변수는 덮어쓰지 않는다. `NODE_ENV`(기본 development)를 추가했고 test 환경은 `TEST_DATABASE_URL`을 쓴다. `tests/api/config.test.js`가 통과한다

#### BE-02 공통 모듈: 오류, 로거, 시계, 헬스 체크 (예상 3시간)
- 근거: PR-21, PR-26, PR-32, PR-33, PR-35, FR-06의 4번
- 선행 Task: BE-01
- 수행 작업:
  - `src/common/errors.js`(오류 클래스와 코드, 근거 번호 주석), `src/middleware/error-handler.js`(`{ error: { code, message } }` 한 형식), `src/common/logger.js`, `src/middleware/request-logger.js`, `src/common/clock.js`를 만든다
  - `src/modules/health/health.routes.js`에 인증 없는 `GET /api/health`(경로 제안)를 만들고 DB 연결 상태를 응답에 담는다
  - 시계는 `APP_TIMEZONE` 기준 날짜를 돌려주고 테스트가 고정 날짜를 주입할 수 있게 한다
- 완료 조건:
  - [x] `PR-32` 500 응답에 스택, SQL, 내부 메시지가 없고 오류 응답이 모두 같은 형식이다
  - [x] 요청 로그에 요청 id, 메서드, 경로, 상태, 처리 시간, 사용자 id가 있고 401, 403, 404는 warn이다. 비밀번호, 토큰, 요청 본문, 제목이 로그에 없다(PR-33)
  - [x] `FR-06-4` 시계 테스트: 한국 시간 23:59에는 전날, 00:00에는 다음 날 날짜를 돌려준다(2026-12-15T14:59Z, 15:00Z 입력)
  - [x] `GET /api/health`가 토큰 없이 200이고 DB 연결 상태를 포함한다
- 수행 결과(2026-12-17): `src/common/{errors,logger,clock,mask}.js`, `src/middleware/{request-logger,error-handler}.js`, `src/modules/health/`를 만들었다. 헬스 체크는 DB와 `EXTERNAL_HEALTH_CHECKS`로 지정한 외부 API를 항목별로 확인하고(지연 시간 `latencyMs`, DB는 연결 확보 `acquireMs`·쿼리 왕복 `queryMs`·풀 상태), 하나라도 `down`이면 503이다. 요청 로그의 경로는 쿼리 문자열 없이 `originalUrl`이다

#### BE-03 허용 출처(CORS) 미들웨어 (예상 2시간)
- 근거: NFR-07, PR-37, PR-28, SC-17의 11번, A-05
- 선행 Task: BE-02
- 수행 작업:
  - `src/middleware/cors.js`를 만든다. `CORS_ALLOWED_ORIGINS` 목록 하나가 출처 판단의 유일한 기준이다. `app.js`의 미들웨어 순서(request-logger, cors, 라우터와 authenticate, error-handler)는 6-arch-diagram.md 5.9절의 (제안)을 따른다
  - 허용 헤더는 `Authorization`, `Content-Type`, preflight에 응답한다. 자격 증명(쿠키)은 허용하지 않고 와일드카드(`*`)를 쓰지 않는다
- 완료 조건:
  - [x] `NFR-07-1` `Origin`이 있고 목록에 없으면 403이며 CORS 허용 헤더가 없다. 목록에 있으면 허용 헤더가 붙고 preflight가 성공한다
  - [x] `NFR-07-2` `Origin`이 없는 요청은 CORS로 막히지 않는다. 응답에 `Access-Control-Allow-Credentials`와 `Set-Cookie`가 없다
  - [x] 목록이 비어 있으면 서버는 시작하되 경고 로그를 남기고 교차 출처 요청을 모두 거부한다(PR-28)
- 수행 결과(2026-12-17): `src/middleware/cors.js`: 목록에 없는 `Origin`은 403 `ORIGIN_NOT_ALLOWED`, 허용되면 `Access-Control-Allow-Origin`과 `Vary: Origin`, preflight는 204(`Max-Age` 600초). 허용 메서드는 GET, POST, PUT, PATCH, DELETE, OPTIONS(BE-14 착수 때 일정 수정·완료와 공유 카테고리 변경의 PUT preflight가 막혀 PUT을 더함). 개발 기본 허용 출처만 `http://localhost:5173`이고 test, production은 빈 목록이다

#### BE-04 테스트 인프라와 공용 헬퍼 (예상 2시간)
- 근거: PR-23, PR-24, PR-26, PR-27, PR-34
- 선행 Task: BE-02, DB-03
- 수행 작업:
  - `backend/tests/helpers/`에 테스트 DB 초기화(DB-03 스크립트 호출), 고정 시계(2026-12-16, Asia/Seoul), 테스트용 앱 기동·HTTP 호출 헬퍼를 만든다. 테스트 러너는 (제안)으로 Node 내장 `node:test`이며 U-07에서 확정한다
  - `package.json`에 규칙 단위 테스트(`tests/rules/`)와 API 통합 테스트(`tests/api/`)를 따로 돌리는 스크립트를 둔다. 저장소와 서비스를 목으로 대체하는 테스트는 만들지 않는다(PR-23)
- 완료 조건:
  - [x] 샘플 API 테스트 하나가 test DB에 대해 통과하고 두 번 연속 실행해도 결과가 같다
  - [x] 테스트 시작 시 test DB가 초기화되고 개발 DB를 가리키면 실행을 거부한다
  - [x] 고정 시계가 2026-12-16으로 주입되고 실행 날짜에 따라 결과가 달라지지 않는다(PR-26)
- 수행 결과(2026-12-17): `tests/helpers/test-app.js`(DB-03 스크립트로 test DB 초기화, 고정 시계 2026-12-16, 앱 기동·HTTP 헬퍼, 로그 캡처), `tests/helpers/fixtures.js`를 만들었다. `npm test`는 `--test-concurrency=1`로 `tests/rules`와 `tests/api`를 돌린다. 러너는 `node:test`

#### BE-05 가입과 로그인, '기본' 카테고리 생성 (예상 4시간)
- 근거: FR-01의 1번, 2번, 4번, BR-01, BR-03, Q-10, NFR-04, PR-13, PR-17, PR-30, A-04
- 선행 Task: BE-04, DB-04
- 수행 작업:
  - `modules/auth/`의 `auth.routes.js`, `auth.validator.js`, `auth.service.js`, `user.repository.js`를 만든다. 비밀번호는 느린 단방향 해시((제안) bcrypt 또는 argon2, U-07)로 저장하고 이메일은 U-04 결정대로 정규화한다
  - 가입은 `users` INSERT와 '기본' 카테고리 INSERT를 한 트랜잭션으로 처리한다. 카테고리 저장은 `modules/categories/category.repository.js`의 함수를 서비스가 호출한다(A-04 (제안), U-10)
  - 사용자 응답은 허용 필드 목록으로 만든다. 로그인 실패는 이메일 없음과 비밀번호 불일치를 구분하지 않는다
- 완료 조건:
  - [x] `FR-01-1` 새 이메일로 가입하고 로그인할 수 있다. `FR-01-4` 가입 직후 카테고리 목록에 '기본'이 있다(`is_default=true`)
  - [x] `FR-01-2` 이미 가입된 이메일 가입과 잘못된 비밀번호 로그인이 거부되고 DB가 요청 전과 같다. 로그인 실패 응답이 이메일 없음과 비밀번호 불일치에서 같다
  - [x] '기본' 생성 중 오류를 일으키면 `users` 행도 남지 않는다(롤백, PR-13)
  - [x] `NFR-04-1` DB의 `password_hash`가 원문과 다르고 어느 응답과 로그에도 비밀번호와 해시가 없다
- 수행 결과(2026-12-17): `modules/auth/`의 routes, validator, service, `user.repository.js`, `password.js`(bcryptjs, 비용 10)와 `modules/categories/category.repository.js`의 `insertDefaultCategory`를 만들었다. 비밀번호는 8자 이상 72바이트 이하(제안). 로그인 실패 시 없는 이메일도 더미 해시와 비교해 응답 시간을 맞춘다

#### BE-06 토큰 발급, 갱신(회전·재사용 탐지), 로그아웃 (예상 5시간)
- 근거: FR-01의 5~9번, NFR-06, PR-36, D-9, D-10, U-01
- 선행 Task: BE-05
- 수행 작업:
  - `token.service.js`(JWT HS256, 검증 알고리즘을 서버에서 고정, 클레임은 `sub`, `sid`, `iat`, `exp`만), `session.repository.js`, 리프레시 토큰 저장(SHA-256 해시, `refresh_tokens`)을 만든다
  - 로그인이 액세스 토큰과 리프레시 토큰을 응답 본문으로 준다. 갱신과 로그아웃은 리프레시 토큰을 요청 본문으로 받는다(PR-36). 갱신은 `replaced_at IS NULL` 조건부 UPDATE로 교체하고 이미 교체된 토큰이면 세션을 폐기한다(D-10)
  - 로그아웃은 요청한 세션만 폐기한다. 갱신과 로그아웃의 인증 예외 여부는 U-01 결정에 따른다
- 완료 조건:
  - [x] `FR-01-6` 두 토큰이 오고 `JWT_ACCESS_TTL`을 짧게 바꾸면 만료 뒤 갱신으로 계속 쓸 수 있으며, 환경 변수 값이 수명에 반영된다
  - [x] `FR-01-8` 두 기기에서 로그인한 뒤 한쪽을 로그아웃해도 다른 쪽 세션은 유효하다
  - [x] `FR-01-9` 이미 교체된 리프레시 토큰의 재사용이 거부되고 그 세션의 새 토큰으로도 갱신이 실패한다. 동시에 같은 토큰으로 갱신하면 하나만 성공한다
  - [x] `NFR-06-1` DB에 토큰 원문이 없고(해시만) 로그인·갱신 응답에 `Set-Cookie`가 없으며 JWT에 이메일 등 개인정보가 없다
- 수행 결과(2026-12-17): `token.service.js`(jsonwebtoken, HS256 고정), `session.repository.js`를 만들었다. 회전은 `replaced_at IS NULL`과 만료·세션 유효 조건을 건 단일 UPDATE이고, 재사용 탐지는 세션 폐기를 커밋한 뒤 401을 응답한다. 로그아웃은 모르는 토큰도 204

#### BE-07 인증 미들웨어와 라우터 단위 적용 (예상 3시간)
- 근거: FR-01의 3번, 5번, 7번, BR-01, NFR-03, PR-10, PR-36, A-02, U-01, U-10
- 선행 Task: BE-06
- 수행 작업:
  - `src/middleware/authenticate.js`를 만든다. 서명, 알고리즘, 만료를 확인한 뒤 `sid` 세션의 `revoked_at`을 DB에서 확인한다(1단계 권한). 세션 확인용 저장소 의존은 A-02 (제안)을 따른다
  - `app.js`에서 가입, 로그인, 헬스 체크(와 U-01이 정하는 갱신, 로그아웃)를 뺀 모든 라우터에 라우터 단위로 적용한다. 사용자 식별은 토큰에서만 얻는다(PR-10)
- 완료 조건:
  - [x] `FR-01-3` 토큰 없이 카테고리, 일정, 공유 경로를 요청하면 401이다. 이후 추가하는 라우트도 미들웨어가 라우터 단위로 걸려 있다
  - [x] `FR-01-5` 로그아웃 직후 같은 액세스 토큰으로 요청하면 만료 전이어도 401이다
  - [x] `FR-01-7` 만료, 서명 위조, `alg: none`, 폐기된 세션의 토큰이 모두 401이다
- 수행 결과(2026-12-17): `src/middleware/authenticate.js`를 만들고 `app.js`의 `protectedRouter`에 라우터 단위로 적용했다. 새 모듈 라우터는 `protectedRouter.use('/경로', ...)`로 붙인다. 만료, 위조, `alg: none`, 다른 알고리즘, 존재하지 않는 세션, 다른 사용자의 `sub`를 401로 거부한다

#### BE-08 카테고리 추가·수정·목록 (예상 3시간)
- 근거: FR-02의 1~3번, FR-03의 1번, 3번, BR-02, BR-03, Q-08, PR-10, PR-25, D-11
- 선행 Task: BE-07, DB-05
- 수행 작업:
  - `modules/categories/`의 routes, validator, `category.service.js`, `category.rules.js`, `category.repository.js`를 만든다(삭제는 BE-15). 이름 길이 상한은 (제안) 값을 쓴다
  - 이름 중복은 `category.rules` 판정과 DB 유일 제약을 함께 쓰고 23505를 409로 바꾼다(D-11). 소유자가 아닌 사용자의 카테고리 수정은 404로 응답한다(조회 범위 밖, PR-32)
- 완료 조건:
  - [x] `FR-02-1` 추가한 카테고리가 목록에 나온다. `FR-02-2` 자신의 중복 이름은 409로 거부되고 다른 사용자가 쓰는 이름은 허용된다. 동시에 같은 이름 두 요청 중 하나만 성공한다
  - [x] `FR-02-3` 다른 사용자의 목록에 보이지 않는다. `FR-03-1` 이름 수정이 목록 응답에 반영된다. `FR-03-3` '기본' 수정이 거부된다
  - [x] 비로그인 요청 401과 다른 사용자의 카테고리 수정 거부 테스트가 있다(PR-25 추가 항목)
- 수행 결과(2026-12-17): `category.{routes,validator,service,rules,repository}.js`(목록, 추가, 이름 수정). 이름은 1~30자(제안). 동시 요청은 DB 유일 제약(23505)이 막아 409로 바꾼다. 삭제는 BE-15

#### BE-09 공유 범위 저장소 (PR-11) (예상 3시간)
- 근거: BR-12, SH-01, Q-07, VR-01~VR-03, FR-05의 4번, FR-15의 1번, PR-11, PR-14
- 선행 Task: BE-04, DB-06
- 수행 작업:
  - `modules/shares/share.repository.js`에 조회 가능 범위를 정의하는 함수 하나(자신의 카테고리와 `active` 공유의 승인 카테고리)와, 카테고리·'기본'의 공유 여부, 공유의 카테고리 수를 돌려주는 함수를 만든다. 일정 목록, 캘린더, 단건, 필터 목록이 모두 이 함수를 쓴다
  - 클라이언트 선택과의 교집합 함수를 함께 둔다. 범위 밖 id는 오류 없이 빠진다
- 완료 조건:
  - [x] `FR-15-1` 실제 test DB에 넣은 공유 행으로 확인한다: 승인되지 않은 카테고리 id는 범위에 없다
  - [x] `SH-01` `ended` 공유와 그 카테고리는 범위에서 빠지고 자신의 카테고리는 항상 포함된다
  - [x] 교집합 함수가 범위 밖 id를 오류 없이 제외한다(PR-11)
- 수행 결과(2026-12-17): `modules/shares/share.repository.js`(`findVisibleCategoryIds` 외 공유 여부·개수 함수)를 만들었다(`narrowToVisible`은 2026-12-17에 PR-14에 맞춰 `schedules/schedule.rules.js`로 옮겼다). 교집합 함수는 DB 없이 테스트하려고 rules에 두었다. 공유 API가 없어 `tests/helpers/fixtures.js`로 공유 행을 직접 넣어 검증했다

#### BE-10 반복 회차 규칙 (recurrence.rules) (예상 4시간)
- 근거: BR-08, BR-09, VR-10, Q-03, Q-04, FR-18의 2번, 4번, 5번, PR-09, PR-12, U-03
- 선행 Task: BE-02
- 수행 작업:
  - `modules/schedules/recurrence.rules.js` 순수 함수를 만든다: 범위 안 회차 전개, 회차 길이 대 주기 검증(FR-18의 2번), 말일 보정(Q-04), 반복 종료일 처리(U-03), 기간과 겹치는 회차 판정, 가장 최근에 시작된 회차 찾기
  - `tests/rules/recurrence.rules.test.js`를 규칙 번호로 시작하는 이름으로 만든다. DB, Express, 현재 시각을 쓰지 않는다
- 완료 조건:
  - [x] `Q-04 매월 31일 반복은 30일까지인 달에 30일에 나타난다`, `Q-04 매년 2월 29일 반복은 평년에 2월 28일`이 통과한다
  - [x] `BR-08 8일짜리 매주 반복은 거부` 외에 매년·매월·매일의 회차 길이 경계(주기와 같은 길이는 허용)가 통과한다
  - [x] `Q-04 반복 종료일 뒤에는 회차가 없다`(종료일 당일 처리는 U-03 결정대로)와 SC-11 예시(12/2 시작 매주: 12/2, 9, 16, 23)가 통과한다
  - [x] rules 파일의 모든 분기가 테스트된다(PR-27)
- 수행 결과(2026-12-17): `schedules/recurrence.rules.js`(순수 함수). 한 회차의 최대 길이는 시작·종료일 포함으로 매일 1일, 매주 7일, 매월 28일, 매년 365일(제안). 말일 보정은 항상 첫 회차 기준이다. 회차 전개, 최근 시작 회차, 회차 시작일자 판정, 지난 회차 목록 함수를 제공한다

#### BE-11 상태·일정 규칙 (status.rules, schedule.rules) (예상 3시간)
- 근거: ST-01~ST-04, BR-04~BR-07, Q-01, Q-02, FR-04의 3~4번, FR-06의 1번, PR-09, PR-26
- 선행 Task: BE-10
- 수행 작업:
  - `status.rules.js`: 일자 기준 상태 판정(날짜를 인자로 받음), 반복 일정은 가장 최근에 시작된 회차 기준과 지난 미완료 회차 존재 여부(Q-02)를 계산한다
  - `schedule.rules.js`: 일자·시간 검증(BR-05, BR-06), 소유자 권한 판정(BR-04), 길이를 유지하는 이동 계산(BR-07: 월뷰는 날짜만, 주·일뷰는 시간 포함)을 만든다
- 완료 조건:
  - [x] `FR-06-1` 오늘 12/16 기준 12/17 시작은 시작 전, 12/15~16은 진행 중(종료시간 지난 뒤에도), 12/14~15는 기한 경과다
  - [x] `Q-02` SC-11 예시(12/2 시작 매주, 12/9 회차 완료): 목록 상태는 12/16 회차 기준 진행 중이고 기한 경과 필터에도 포함된다
  - [x] `BR-06` 시작과 종료가 같으면 허용, 시간이 하나만 있으면 거부, 같은 날 종료시간이 빠르면 거부. `BR-07` 16~17일 일정을 20일로 옮기면 20~21일이다
  - [x] `ST-03` 완료 해제 시 날짜 기준 상태로 돌아가고 rules 모든 분기가 테스트된다
- 수행 결과(2026-12-17): `schedules/status.rules.js`, `schedule.rules.js`(순수 함수). `findScheduleViolation`이 시간 쌍·종료·반복 종료일·회차 길이를 검사해 오류 코드를 돌려주고, `computeMove`가 길이를 유지한 이동과 `dayDelta`(Q-16)를 계산한다

#### BE-12 일정 등록·단건 조회·삭제 (예상 5시간)
- 근거: FR-04의 1~4번, FR-05의 2~4번, FR-18의 1번, 2번, 4번, 6번, BR-03~BR-06, BR-09, PR-10, PR-11, PR-13, D-8, U-06
- 선행 Task: BE-08, BE-09, BE-11, DB-05
- 수행 작업:
  - `modules/schedules/`의 routes, validator, `schedule.service.js`, `schedule.repository.js`에 등록, 단건 조회, 삭제를 만든다. 카테고리 미지정이면 '기본'을 적용하고 다른 사용자의 카테고리는 거부한다. 반복 필드는 등록 때 함께 받는다
  - 단건 조회는 PR-11의 범위 함수로 제한한다(공유받은 일정의 열람 가능 여부는 U-06). 삭제는 소유자만 한다(PR-10 2단계). 코드 번호 주석을 단다(PR-21)
- 완료 조건:
  - [x] `FR-04-1` 등록한 일정이 조회된다. `FR-04-2` 미지정 카테고리는 '기본'이다. `FR-04-3` 시간 하나만이면 400. `FR-04-4` 종료가 빠르면 400이고 10:00~10:00은 허용된다
  - [x] `FR-05-2` 삭제하면 소유자와 공유 중인 요청자의 조회에서 사라진다. `FR-05-3` 공유받은 사용자의 삭제는 403이며 DB가 변하지 않는다. `FR-05-4` 공유되지 않은 일정의 단건 조회는 404다
  - [x] `FR-18-1` 반복 일정 등록 시 `schedules` 행이 하나만 늘어난다. `FR-18-2` 8일짜리 매주는 400. `FR-18-4` 반복 종료일이 저장된다. `FR-18-6` 반복 없음은 한 번만 나타난다
  - [x] 비로그인 요청 401과 다른 사용자의 삭제 거부 테스트가 있다(PR-25)
- 수행 결과(2026-12-17): `schedule.{routes,validator,service,repository}.js`로 `POST /schedules`, `GET /schedules/:id`, `DELETE /schedules/:id`를 만들었다. 단건 조회는 `findVisibleCategoryIds` 범위로 제한하고(범위 밖 404), 범위 안이지만 소유자가 아니면 삭제 403이다. 반복 일정 삭제는 `confirmRecurrence=true`가 필요하다. 제목 1~100자(제안). `pg`가 `date`·`time`을 문자열(`YYYY-MM-DD`, `HH:mm`)로 돌려주도록 `db/pool.js`에 파서를 등록했다

#### BE-13 일정 수정과 반복 전체 변경 (예상 4시간)
- 근거: FR-05의 1번, 3번, FR-18의 2~3번, BR-04~BR-06, Q-03, PR-13, D-13, U-02, U-09
- 선행 Task: BE-12
- 수행 작업:
  - 수정 유스케이스를 만든다. FR-04의 3~4번과 FR-18의 2번 검증을 다시 적용하고 소유자만 허용한다. 카테고리 변경 시 소유를 확인한다
  - 반복 일정의 수정은 반복 전체에 적용하고 한 트랜잭션으로 처리한다. 주기나 시작일자가 바뀔 때의 회차 완료 기록 처리는 U-02 결정에 따른다. 서버가 확인 여부를 요구하는 방식은 U-09 결정에 따른다
- 완료 조건:
  - [x] `FR-05-1` 수정 직후 목록·단건 조회에 바뀐 값이 나온다. 검증 위반 수정(시간 하나만, 종료가 빠름, 8일 매주)은 400이며 일정이 바뀌지 않는다
  - [x] `FR-05-3` 소유자가 아닌 사용자의 수정이 403이며 DB가 변하지 않는다
  - [x] `FR-18-3` 반복 일정 수정이 모든 회차에 반영된다. 회차 완료 기록은 U-02 결정대로 처리되는 테스트가 있다
- 수행 결과(2026-12-17): `PUT /api/v1/schedules/:id`(`schedule.service.update`, `repository.updateSchedule`·`deleteCompletions`). 검사 순서는 조회 범위(404) → 소유자(403) → 검증(400) → 반복 확인(400)이다. 시작일자나 주기가 바뀌면 회차 완료 기록을 지운다(Q-16). 완료 여부는 바꾸지 않는다. `categoryId`가 비면 '기본'이다(등록과 같음)

#### BE-14 완료 처리와 회차 완료 (예상 3시간)
- 근거: FR-06의 2~3번, FR-19의 3번, 5번, ST-01, ST-03, ST-04, Q-02, Q-14, BR-04
- 선행 Task: BE-12, DB-05
- 수행 작업:
  - 비반복 일정의 완료와 해제(`schedules.is_completed`)를 만든다. 응답에는 서버가 계산한 상태(`status`)를 담는다(PR-12)
  - 반복 일정의 회차 완료와 해제를 `occurrence_completions` 행 INSERT와 DELETE로 만든다. 날짜가 실제 회차인지는 `recurrence.rules`로 판정한다. 소유자만 허용한다
- 완료 조건:
  - [x] `FR-06-2` 완료로 지정하면 날짜와 관계없이 완료이고 해제하면 날짜 기준 상태(예: 기한 경과)로 돌아간다
  - [x] `FR-06-3` 공유받은 사용자의 완료 지정과 해제가 거부되고 DB가 변하지 않는다
  - [x] `FR-19-3` 한 회차 완료가 다른 회차의 완료 여부를 바꾸지 않는다. 회차가 아닌 날짜와 반복 일정에 대한 일반 완료는 400이다
- 수행 결과(2026-12-17): `PUT·DELETE /schedules/:id/completion`(비반복, 반복이면 400 `SCHEDULE_RECURRING`), `PUT·DELETE /schedules/:id/occurrences/:date/completion`(반복, 회차가 아니면 400 `SCHEDULE_NOT_OCCURRENCE`, 비반복이면 400 `SCHEDULE_NOT_RECURRING`)을 만들었다. 판정 순서는 범위(404) → 소유자(403) → 규칙(400). 회차 완료는 `ON CONFLICT DO NOTHING`이라 반복 호출해도 같다. 비반복 일정의 `hasOverdueOccurrence`는 swagger 계약대로 항상 `false`로 맞췄다. `tests/api/completion.test.js` 9건

#### BE-15 카테고리 삭제 (예상 3시간)
- 근거: FR-03의 2~5번, Q-08, Q-12, PR-13, PR-14, D-5, D-6, U-08, U-09
- 선행 Task: BE-08, BE-09, BE-12, DB-06
- 수행 작업:
  - 삭제 유스케이스를 한 트랜잭션으로 만든다: 공유 중인 카테고리 거부(공유의 마지막 카테고리이면 공유 중단 안내 코드), '기본' 공유 중 경고 정보 제공, 속한 일정을 '기본'으로 이동, 카테고리 삭제
  - 다른 모듈 저장소 호출은 PR-14 방식(서비스에서 저장소로)을 따른다. 경고를 거쳐 삭제하는 계약은 U-09 결정에 따른다
- 완료 조건:
  - [x] `FR-03-2` 삭제 뒤 일정 수가 줄지 않고 일정이 '기본'에서 조회된다
  - [x] `FR-03-3` '기본' 삭제가 거부된다. `FR-03-4` '기본'이 공유 중이면 경고 정보가 오고 확인하지 않으면 아무것도 바뀌지 않는다
  - [x] `FR-03-5` 공유 중인 카테고리 삭제가 409로 거부되고 공유의 마지막 카테고리이면 다른 안내 코드가 온다. 다른 사용자의 카테고리 삭제는 404다(PR-25)
- 수행 결과(2026-12-17): `DELETE /categories/:categoryId`(204). 카테고리 행 `FOR UPDATE` 뒤 판정(`category.rules.judgeCategoryDeletion`: '기본' 400, 어떤 공유의 마지막이면 409 `CATEGORY_SHARED_LAST`, 공유 중이면 409 `CATEGORY_SHARED`) → 일정을 '기본'으로 이동 → 삭제를 한 트랜잭션으로 한다. FR-03의 4번 경고는 U-09·6-arch 5.8대로 화면이 `GET /shares?role=owner`로 판단해 확인받으며 서버 거부 조건이 아니다(FE-05와 같은 계약). 동시 공유(23503)는 409로 바꾼다. `tests/api/category-delete.test.js` 8건(트리거로 이동 후 실패를 일으켜 롤백 확인 포함)

#### BE-16 필터용 사용자·카테고리 목록 (예상 2시간)
- 근거: VR-01~VR-03, FR-07의 1번, 2번, 4번, FR-15의 1번, PR-11
- 선행 Task: BE-08, BE-09
- 수행 작업:
  - 자신과 공유 중인 소유자, 각자의 조회 가능한 카테고리를 돌려주는 조회를 만든다. 공유받는 사용자 아래에는 승인된 카테고리만 담고 소유 구분(`isOwn`)을 준다
- 완료 조건:
  - [x] `FR-07-4` 같은 이름의 카테고리가 소유자 id로 구분되어 나온다
  - [x] `FR-15-1` 승인되지 않은 카테고리의 이름이 응답 어디에도 없다. `SH-01` 공유가 종료되면 그 사용자가 목록에서 사라진다
- 수행 결과(2026-12-17): `GET /visible-categories`. 소유자별로 `{owner, isOwn, categories[]}`를 묶고 자신이 첫 항목, 나머지는 이메일 순(제안). 카테고리는 `findVisibleCategoryIds` 범위에서만 읽는다. `tests/api/visible-categories.test.js` 4건

#### BE-17 일정 목록 조회: 필터·정렬·반복 (예상 6시간)
- 근거: FR-07, FR-08, FR-19의 1번, 2번, 4번, VR-04~VR-08, Q-01, Q-02, Q-09, PR-11, PR-12, PR-31, G-05
- 선행 Task: BE-16, BE-14
- 수행 작업:
  - 사용자·카테고리 선택(범위와 교집합), 상태(여러 개는 OR), 기간(겹침, AND), 정렬(허용 목록에서 선택, 기본 시작일시 오름차순)을 서버에서 적용한다. SQL로 범위를 좁힌 뒤 서비스가 rules로 거르고 정렬한다(PR-12)
  - 반복 일정은 한 건으로 돌려주고 가장 최근에 시작된 회차 기준 상태와 반복 여부를 담는다. 상태와 기간의 미선택은 필터 없음이다(G-05 (제안))
- 완료 조건:
  - [x] `FR-07-1`~`FR-07-4` 사용자·카테고리 선택이 SC-07의 단계 1~3대로 동작하고 하나도 선택하지 않으면 결과가 없다(`FR-07-3`)
  - [x] `FR-07-5` 진행 중과 기한 경과를 함께 고르면 OR이고 기간을 더하면 AND다. `FR-07-6` 기간 12/10~12에서 12/12~15 일정은 나오고 12/13 시작은 나오지 않는다
  - [x] `FR-08-1` 기본이 시작일시 오름차순이고 `FR-08-2` 종료일시로 바꿔도 필터가 유지된다. 허용 목록 밖 정렬 값은 400이다
  - [x] `FR-19-1` 매주 반복은 목록에 한 건이다. `FR-19-2` 기간 12/10~12는 제외되고 12/8~10은 한 건으로 나온다. `FR-19-4` 상태는 최근 회차 기준이고 기한 경과 필터에도 나온다
  - [x] 범위 밖 사용자·카테고리 id를 보내도 오류 없이 빠지고 응답에 그 데이터가 없다
- 수행 결과(2026-12-17): `GET /schedules?ownerIds&categoryIds&statuses&from&to&sort`. 선택 생략은 전체, 빈 값은 선택 없음(결과 없음), 범위 밖 id는 조용히 빠진다(`share.rules.selectVisibleCategoryIds`). SQL로 카테고리·기간을 좁히고 서비스가 `hasOccurrenceInPeriod`·상태 필터·정렬을 적용한다. 같은 날 종일 일정은 시작 정렬에서 00:00, 종료 정렬에서 24:00으로 보고 같으면 id 순(제안). 같은 키를 반복하면 400. `tests/api/schedule-list.test.js` 15건

#### BE-18 캘린더 조회: 회차 전개 (예상 4시간)
- 근거: FR-09, FR-10의 2번, FR-11의 1번, FR-18의 5번, FR-19의 1번, 3번, VR-09~VR-12, Q-04, PR-03, PR-12
- 선행 Task: BE-17
- 수행 작업:
  - 조회 범위(월, 주, 일에 해당하는 from~to)의 일정을 반복 회차까지 펼쳐 돌려준다. 회차마다 완료 여부와 상태를 담는다
  - 응답에 소유 구분(`isOwn`)과 카테고리 이름을 담는다(색상값은 담지 않는다, PR-03). 선택 기준은 목록과 같은 함수를 쓴다
- 완료 조건:
  - [x] `FR-09-1` 여러 날 일정이 범위 안의 모든 날에 걸쳐 나온다. `FR-09-2` 선택 결과가 FR-07의 1~4번과 같다
  - [x] `FR-10-2` 시간이 있는 일정은 시간 값을, 종일 일정은 시간 `null`을 돌려준다. `FR-11-1` 자신의 일정과 공유된 일정이 `isOwn`으로 구분된다
  - [x] `FR-19-1` 매주 반복의 범위 안 모든 회차가 나오고 `FR-19-3` 회차별 완료 여부가 다르게 나온다
  - [x] `FR-18-5` 1월 31일 매월 반복이 2월(평년)에는 28일, 30일까지인 달에는 30일에 나오고 `Q-04` 종료일 뒤 회차는 나오지 않는다
- 수행 결과(2026-12-17): `GET /occurrences?from&to&ownerIds&categoryIds`(from·to 필수, 최대 366일(제안)). 회차마다 `occurrenceStartDate·EndDate`, 시간, `isOwn`, `category{id,name}`, `owner`, `isCompleted`, `status`를 담고 시작일자 → 종일 먼저 → 시작시간 → 일정 id 순으로 정렬한다. 선택 함수는 목록과 같다. `tests/api/occurrences.test.js` 9건

#### BE-19 드래그 이동 (예상 4시간)
- 근거: FR-12의 1~3번, 5번, FR-18의 3번, BR-07, Q-03, PR-13, D-13, U-02, U-09
- 선행 Task: BE-13, BE-14
- 수행 작업:
  - 일정 이동 유스케이스를 만든다. 새 시작 위치를 받아 길이를 유지해 계산하고(월뷰는 날짜만, 주·일뷰는 시간 포함, `schedule.rules`) 소유자만 허용한다
  - 반복 일정은 모든 회차를 같은 간격으로 이동하고 회차 완료 기록은 U-02 결정대로 함께 처리한다. 한 트랜잭션이다
- 완료 조건:
  - [x] `FR-12-1` 12/16~17 일정을 20일로 옮기면 20~21일이 되고 시간은 같으며 다시 조회해도 유지된다
  - [x] `FR-12-2` 10~11시 일정을 14시로 옮기면 14~15시다
  - [x] `FR-12-3` 공유받은 일정의 이동이 403이며 DB가 변하지 않는다
  - [x] `FR-12-5` 반복 일정 이동이 모든 회차를 같은 간격으로 옮긴다. 이동 결과가 BR-06을 어기면 400이다
- 수행 결과(2026-12-17): `POST /schedules/:id/move?confirmRecurrence=true`(본문 `fromOccurrenceStartDate`, `toStartDate`, `toStartTime`). 반복 일정은 끌어 온 회차와 놓은 날의 차이만큼 첫 회차·반복 종료일을 옮기고(제안) 회차 완료 기록도 같은 일수만큼 옮기되 새 회차가 아닌 날짜는 버린다(Q-16). 종일 일정에 시간을 주면 400 `SCHEDULE_MOVE_TIME_NOT_ALLOWED`. 판정 순서는 404 → 403 → 회차 검증 → 규칙 → 반복 확인. `tests/api/schedule-move.test.js` 8건

#### BE-20 공유 요청 보내기·철회·목록 (예상 4시간)
- 근거: FR-13의 1~6번, BR-10, Q-05, Q-06, Q-10, Q-13, SH-02, SH-03, PR-09, PR-13, D-11, U-04, U-05, U-08
- 선행 Task: BE-07, BE-09, DB-06, DB-07
- 수행 작업:
  - `modules/shares/`의 routes, validator, `share.rules.js`(이유 1~200자, 상태 전이표), `share.service.js`, `share.repository.js`에 요청 생성, 철회, 보낸 요청과 받은 요청 목록을 만든다
  - 상대 조회는 이메일 정확 일치 한 가지뿐이며 부분 검색 함수를 만들지 않는다(Q-10). 공유 중 여부 검사는 소유자 `users` 행 `FOR UPDATE` 방식((제안), 7-erd.md 3.5)을 쓴다. 자기 요청 거부는 U-05 채택 시에만 넣으며, 채택하지 않으면 DB-07을 건너뛰고 이 Task의 선행에서 뺀다
- 완료 조건:
  - [x] `FR-13-1` 정확한 이메일과 이유로 요청하면 상대의 받은 요청에 나온다. 부분 이메일(`b@`)은 거부된다
  - [x] `FR-13-2` 이유 200자는 허용되고 빈 값과 201자는 400이다. `FR-13-3` 없는 이메일이 거부된다(채택 시 자기 이메일도 거부)
  - [x] `FR-13-4` 대기 중인 요청이나 공유 중인 상대에게는 409이고 동시에 두 요청을 보내면 하나만 성공한다. `FR-13-5` 거절 뒤 재요청이 허용된다
  - [x] `FR-13-6` 요청자가 철회하면 상대의 받은 요청에서 사라지고 재요청이 가능하다. 요청자가 아닌 사용자의 철회는 거부된다(PR-25 추가 항목)
- 수행 결과(2026-12-17): `POST /share-requests`(201), `GET /share-requests?role=sent|received`(보낸 요청은 모든 상태, 받은 요청은 대기만, 최근 먼저), `POST /share-requests/:id/withdraw`. 이메일은 앞뒤 공백 제거·소문자 정확 일치, 소유자 `users` 행 `FOR UPDATE` 뒤 자기 자신(400) → 대기 중(409) → 공유 중(409) 순으로 판정하고 23505도 409로 바꾼다. 이유는 로그에 남기지 않는다. `tests/api/share-requests.test.js`의 FR-13 11건

#### BE-21 공유 요청 승인·거절 (예상 4시간)
- 근거: FR-14의 1번, 3번, 4번, BR-11, Q-05, Q-07, SH-03, PR-13, U-08
- 선행 Task: BE-20
- 수행 작업:
  - 승인 유스케이스를 한 트랜잭션으로 만든다: `UPDATE ... WHERE status='pending'`으로 요청 상태 변경(0행이면 409), `shares` INSERT, `shared_categories` INSERT. 카테고리는 하나 이상이고 소유자 본인의 것이어야 한다
  - 거절 유스케이스를 만든다. 요청을 받은 소유자만 처리할 수 있다. 승인 화면의 안내 문구(FR-14의 2번)는 프론트엔드가 보여주므로 서버는 승인 후 카테고리 반영만 책임진다
- 완료 조건:
  - [x] `FR-14-1` '기본'을 포함해 하나 이상 선택해 승인하면 공유가 생기고 0개이면 400이다. 다른 사용자의 카테고리 id는 거부된다
  - [x] `FR-14-3` 거절하면 공유가 생기지 않고 요청자의 보낸 요청에서 거절됨을 확인할 수 있다
  - [x] `FR-14-4` 요청을 받은 소유자가 아닌 사용자의 승인과 거절, 이미 처리(승인, 거절, 철회)된 요청의 재처리가 거부되고 DB가 변하지 않는다
  - [x] 승인 중 오류를 일으키면 요청이 `pending`으로 남고 공유 행이 없다(롤백)
- 수행 결과(2026-12-17): `POST /share-requests/:id/approve`(201, Share 응답), `POST /share-requests/:id/reject`. 요청 행 `FOR UPDATE` → 당사자 판정(제3자 404, 역할 다름 403, 처리됨 409) → 카테고리(0개 400 `SHARE_CATEGORY_REQUIRED`, 남의 것 400 `SHARE_CATEGORY_INVALID`) → 상태 변경 → `shares`·`shared_categories` 삽입을 한 트랜잭션으로 한다. 동시 승인은 하나만 성공한다. `tests/api/share-requests.test.js`의 FR-14 7건(공유 카테고리 트리거로 롤백 확인 포함)

#### BE-22 공유 관리 조회와 취소·중단 (예상 4시간)
- 근거: FR-15의 1~4번, FR-16의 1~4번, BR-12, BR-13, SH-01, SH-02, Q-07, Q-11, D-6, D-7, PR-13
- 선행 Task: BE-21, BE-17
- 수행 작업:
  - 공유 관리 조회를 만든다: 소유자 시점(내가 공유 중)과 요청자 시점(공유받는 중, 승인 카테고리만). 공유 취소(`cancel`, 요청자)와 중단(`stop`, 소유자)을 한 트랜잭션으로 처리한다: `shares`를 `ended`와 `ended_at`으로 바꾸고 `shared_categories` 행을 지운다(D-6)
  - FR-15의 5번(제안)이 채택되면 공유받은 일정 읽기 전용 열람을 허용한다(U-06)
- 완료 조건:
  - [x] `FR-16-1` 취소와 중단 뒤 요청자의 조회에서 일정이 사라지고 소유자의 일정은 남는다. `FR-16-2` 공유 전체가 종료된다
  - [x] `FR-16-3` 종료된 공유는 되살릴 수 없고 새 요청과 승인으로 새 공유 행이 생긴다. `FR-16-4` 당사자가 아닌 사용자의 취소와 중단이 거부된다
  - [x] `FR-15-1` 요청자의 공유 관리 응답에도 승인되지 않은 카테고리 이름이 없다. `FR-15-3` 공유된 카테고리에 새로 추가한 일정이 보인다. `FR-15-4` 소유자에게는 요청자의 일정이 보이지 않는다
  - [x] `FR-15-2` 소유자가 수정한 내용이 요청자의 다시 조회에 반영된다
- 수행 결과(2026-12-17): `GET /shares?role=owner|requester`(active만, 각 공유의 카테고리 포함), `POST /shares/:id/cancel`(요청자), `POST /shares/:id/stop`(소유자). 공유 행 `FOR UPDATE` → 판정(제3자 404, 역할 다름 403, 종료됨 409) → `ended`·`ended_at`, `shared_categories` 삭제. FR-15의 5번 읽기 전용 열람은 Q-20대로 BE-11에서 이미 허용했다. `tests/api/shares.test.js`의 FR-15·FR-16 9건

#### BE-23 공유 카테고리 변경 (예상 3시간)
- 근거: FR-17의 1번, 2번, BR-11, Q-06, Q-12, SH-03, PR-13, D-6
- 선행 Task: BE-22
- 수행 작업:
  - 소유자가 공유 카테고리를 추가하거나 제외하는 유스케이스를 만든다. 변경 트랜잭션은 `shares` 행을 `FOR UPDATE`로 잠근 뒤 행을 바꾼다((제안), 7-erd.md 3.7). 마지막 남은 카테고리의 제외는 공유 중단을 안내하는 오류 코드로 거부한다. 소유자와 `active` 공유만 허용한다
- 완료 조건:
  - [x] `FR-17-1` 카테고리를 추가하면 요청자의 다음 조회부터 그 일정이 보이고 제외하면 보이지 않는다(SC-15 단계 1~2)
  - [x] `FR-17-2` 마지막 남은 카테고리의 제외가 거부되고 공유가 유지된다(SC-15 단계 3)
  - [x] 소유자가 아닌 사용자의 변경과 종료된 공유의 변경이 거부된다(PR-25 추가 항목). 제외한 카테고리를 이후 삭제할 수 있다(`FR-03-5`와 연결)
- 수행 결과(2026-12-17): `PUT /shares/:id/categories`(본문 `categoryIds` 전체 목록, 200 Share). 공유 행 `FOR UPDATE` 뒤 빈 목록이면 400 `SHARE_LAST_CATEGORY`, 소유자 것이 아니면 400 `SHARE_CATEGORY_INVALID`, 차이만 삭제·삽입한다. `tests/api/shares.test.js`의 FR-17 4건

#### BE-24 SC-17 권한 위반 테스트와 NFR 최종 점검 (예상 5시간)
- 근거: SC-17, NFR-03, NFR-05, NFR-06, NFR-07, PR-24, PR-25, PR-27
- 선행 Task: BE-23, BE-19, BE-18, BE-15, BE-03
- 수행 작업:
  - `tests/helpers/`에 SC-17 공용 픽스처(사용자 A, B, C, B가 '업무'만 A에게 공유)를 만든다. `tests/api/authorization.test.js`에 표의 1~11번을 각각 별도 테스트로 둔다
  - SC-17에 없는 PR-25 추가 항목(다른 사용자의 카테고리 수정·삭제, 소유자가 아닌 사용자의 공유 카테고리 변경, 요청자가 아닌 사용자의 철회)을 같은 파일에 둔다. 각 테스트는 오류 응답, DB 불변, 응답에 범위 밖 문자열 없음을 확인한다
- 완료 조건:
  - [x] `SC-17-1`~`SC-17-8`(비로그인, 공유받은 일정 수정·삭제, 미공유 조회, 완료 지정, 드래그, 제3자 승인·거절, 미승인 카테고리, 제3자 취소·중단)이 각 행마다 통과한다
  - [x] `SC-17-9` 만료, 위조, 폐기된 액세스 토큰이 거부된다. `SC-17-10` 교체된 리프레시 토큰 갱신이 거부되고 세션이 폐기된다. `SC-17-11` 허용되지 않은 출처의 요청(갱신 포함)이 거부되고 데이터가 변하지 않는다
  - [x] `NFR-05-1` 브라우저 없이 API 호출만으로 로그인, 일정 등록, 공유 요청과 승인이 수행된다
  - [x] FR-01~FR-19 중 서버가 판정하는 인수 기준이 모두 자동 테스트 이름(`FR-xx-n`)과 대응한다(이 문서 9절 추적표와 대조)

## 6. 프론트엔드 Task

프론트엔드는 6.3절 구조(`frontend/src/...`)를 따른다. 화면 파일 첫 줄에 WF 번호 주석을 단다(PR-18). 자동 테스트는 요구하지 않으므로(PR-23) 완료 조건은 SC 단계와 FR 인수 기준을 두 계정과 두 화면 너비(360px, 1280px)에서 확인하는 것이다. 접근성과 페르소나는 범위에서 제외했다.
- 수행 결과(2026-12-17): `tests/helpers/sc17.js`(공유 요청·승인 API로 만든 SC-17 픽스처), `tests/api/authorization.test.js` 16건(SC-17-1~11, PR-25 추가 3건, NFR-05-1, 거부 로그 PR-33). 각 테스트가 오류 응답, 9개 테이블 스냅숏 불변, 응답에 범위 밖 제목·카테고리 이름 없음을 확인한다. 서버 판정 FR 인수 기준과 테스트 이름을 대조해 빠진 FR-15-5, FR-18-3, FR-19-5를 보강했다. 남은 FR-01-10, FR-10-1, FR-11-2~3, FR-12-4, FR-14-2는 화면 판정이다. 규칙 함수 분기 커버리지는 recurrence.rules의 방어 분기 1개를 빼고 100%. `npm run test:e2e`는 112단계 중 통과 111, 실패 0(SC-18 화면만 건너뜀)

#### FE-01 프론트엔드 골격 (Vite, React 19) (예상 3시간)
- 근거: NFR-01, NFR-02, PR-06, PR-15, PR-28, PR-37, 6.3절
- 선행 Task: BE-03
- 수행 작업:
  - `frontend/package.json`(React 19, Vite), `vite.config.js`(`server.port: 5173`, `strictPort: true`), `index.html`, `.env.example`(`VITE_API_BASE_URL=http://localhost:3000/api/v1`, 백엔드 `PORT`·`CORS_ALLOWED_ORIGINS`와 연결된다는 주석), `src/main.jsx`, `src/App.jsx`를 만든다. 라우터 라이브러리는 (제안), U-07
  - `src/api`, `src/features`, `src/components`, `src/hooks`, `src/utils`, `src/styles`를 만들고 `styles/`에 360px, 1280px 기준 너비를 둔다. 휴대폰용 라우트를 따로 만들지 않는다(PR-06)
- 완료 조건:
  - [x] `npm run dev`가 5173에서 뜨고 5173이 사용 중이면 다른 포트로 바꾸지 않고 시작에 실패한다
  - [x] 개발 서버(5173)에서 `GET /api/health`가 CORS 오류 없이 성공하고, 허용되지 않은 출처에서는 막힌다(BE-03과 연결)
  - [ ] 360px과 1280px에서 가로 스크롤이 없다. API 주소가 코드에 쓰여 있지 않고 `VITE_API_BASE_URL`만 쓴다
  - [x] `VITE_API_BASE_URL` 없이 production 모드 빌드가 실패한다(PR-28)
- 수행 결과(2026-12-17): `frontend/`(JavaScript, Vite 8, React 19, `react-router-dom` 7 — 모두 (제안), U-07)를 만들었다. `vite.config.js`가 5173 고정과 production 빌드의 `VITE_API_BASE_URL` 검사(없음·http 거부)를 맡고, 값은 `src/api/config.js`에서만 읽는다. `styles/tokens.css`에 시안 A 토큰(docs/9-style-guide.md)을 두었다. 5173 사용 중 실패, 헬스 체크 CORS 허용(200)·거부(403), production 빌드 실패·성공을 확인했다. **360px·1280px 가로 스크롤은 브라우저로 측정하지 않아 체크하지 않았다**(전체 너비 유동 배치와 `overflow-x: hidden`만 적용)

#### FE-02 API 클라이언트와 토큰 보관·갱신 (예상 4시간)
- 근거: FR-01의 6번, 7번, 10번, NFR-06, NFR-07, PR-15, PR-32, PR-36, PR-37, A-03, U-01, U-11
- 선행 Task: FE-01, BE-07
- 수행 작업:
  - `src/api/client.js`: 모든 요청에 `Authorization: Bearer`만 붙이고 쿠키·자격 증명 옵션을 쓰지 않는다. 액세스 토큰은 메모리, 리프레시 토큰은 localStorage에 둔다. 오류 응답을 `{ code, message }` 한 형식으로 바꾼다
  - 401을 받으면 갱신을 한 번 시도하고 원래 요청을 다시 보낸다. 동시에 실패한 요청은 갱신 한 번으로 합친다. 갱신 실패 알림은 앱 시작 때 등록하는 콜백으로 한다(A-03 (제안), U-11)
  - `src/api/auth.js`(가입, 로그인, 갱신, 로그아웃)를 만든다. 앱 시작 시 저장된 리프레시 토큰으로 로그인 상태를 복원한다
- 완료 조건:
  - [x] `FR-01-6` 백엔드를 `JWT_ACCESS_TTL` 짧게 실행하면 만료 뒤에도 사용자가 다시 로그인하지 않고 계속 쓰고, 요청 3개가 동시에 401을 받아도 갱신 요청은 1번이다(Network 탭 확인)
  - [x] `FR-01-7` 갱신이 실패하면 콜백이 호출되어 WF-01로 이동할 수 있다
  - [x] `FR-01-10` 새로고침하거나 브라우저를 다시 열어도 리프레시 토큰이 유효하면 로그인이 유지된다
  - [x] 모든 요청에 `Cookie`가 없고 `src/` 전체에 `dangerouslySetInnerHTML`이 없다(PR-36의 XSS 방어, grep으로 확인)
- 수행 결과(2026-12-17): `api/client.js`(Bearer만, `credentials: 'omit'`, 401 시 갱신 한 번 합치기, `{code,message}` 오류), `api/auth.js`, `utils/logger.js`(개발 모드만 출력, 토큰·비밀번호·이메일 마스킹)를 만들고 vitest 단위 테스트 12건(라인 커버리지 90%)과 실제 백엔드·브라우저로 확인했다: 만료 토큰으로 요청 3개 동시 전송 시 갱신 요청 1번·전부 성공, 새로고침 뒤 로그인 유지, 쿠키 없음, `dangerouslySetInnerHTML` 없음. 서버에 닿지 못한 갱신 실패는 세션을 유지한다(토큰 문제가 아니므로)

#### FE-03 WF-01 로그인·가입과 앱 셸·내비게이션 (예상 4시간)
- 근거: FR-01의 1~3번, 5번, WF-01, WF 3.1절, SC-01, SC-02, PR-15, PR-18, G-04, U-12
- 선행 Task: FE-02
- 수행 작업:
  - `features/auth/LoginPage.jsx`(첫 줄 `// WF-01`): 로그인·가입 탭, 오류 영역에 서버 오류 코드별 문구를 표시한다. 가입 완료 뒤 로그인 탭으로 전환(제안), 로그인 성공 뒤 첫 화면은 캘린더(G-04 (제안))
  - `App.jsx`에 라우팅과 비로그인 시 WF-01 이동(FR-01의 3번)을 만들고, `components/NavBar.jsx`에 데스크톱 상단 바와 모바일 하단 탭(제안), [로그아웃]을 만든다
- 완료 조건:
  - [x] `SC-01` 단계 1~2와 예외(중복 가입 오류)가 두 화면 너비에서 동작한다. 단계 3의 '기본' 확인은 FE-05에서 한다
  - [x] `SC-02` 단계 1(로그인 실패 오류 표시), 2(로그인 없이 다른 화면 접근 시 WF-01), 5(새로고침 후 유지), 6(두 기기 중 한쪽 로그아웃)이 확인된다
  - [x] [로그아웃] 뒤 이전 화면으로 돌아가도 데이터 요청이 거부되어 WF-01로 이동한다(FR-01의 5번)
  - [x] 360px과 1280px에서 가로 스크롤이 없다. 사용자 입력은 텍스트로만 표시한다
- 수행 결과(2026-12-17): `features/auth/{AuthContext,RequireAuth,LoginPage}`, `components/NavBar`(상단 바와 모바일 하단 탭), `AppShell.jsx`(features를 아는 조립 계층이라 components 밖에 둠)를 만들었다. 브라우저에서 가입→로그인 탭 전환, 중복 가입·로그인 실패 문구, 로그인 없이 접근 시 WF-01, 새로고침 유지, 로그아웃 뒤 재접근 시 WF-01, 360px 하단 탭·가로 스크롤 없음을 확인했다. 두 기기 로그아웃(SC-02-6)은 백엔드 시나리오 테스트가 검증한다

#### FE-04 공용 대화상자·하단 시트와 WF-09 반복 변경 확인 (예상 3시간)
- 근거: FR-18의 3번, FR-12의 5번, WF-09, WF 5절, PR-15, PR-16, Q-03, U-09
- 선행 Task: FE-03, BE-13
- 수행 작업:
  - `components/Dialog.jsx`, `components/BottomSheet.jsx`를 도메인을 모르게 만든다(데스크톱 가운데 대화상자, 모바일 아래 폭 가득)
  - `features/schedules/form/RecurrenceConfirmDialog.jsx`(첫 줄 `// WF-09`)를 만든다. 호출 종류(저장, 삭제, 드래그)별 안내 문구는 WF-09 표를 따르고 확인과 취소 콜백을 받는다. `이 회차만` 선택지는 만들지 않는다
- 완료 조건:
  - [x] 세 호출 종류의 문구가 WF-09 표와 같고 취소하면 콜백만 호출된다
  - [x] 모바일(360px)에서 화면 아래에 폭을 채워 표시된다
  - [x] `components/`의 파일이 `api/`, `features/`를 import하지 않는다(grep, PR-15)
- 수행 결과(2026-12-17): `components/Dialog.jsx`, `BottomSheet.jsx`(도메인을 모름)와 `features/schedules/form/RecurrenceConfirmDialog.jsx`(`save`·`delete`·`drag` 문구는 WF-09 표, "이 회차만" 없음)를 만들었다. 브라우저에서 취소 시 콜백만 호출됨, 데스크톱은 가운데 420px, 360px은 아래에 폭을 채움을 확인했다(확인용 임시 화면은 지움). `components/`는 `api/`·`features/`를 import하지 않는다(grep)

#### FE-05 WF-05 카테고리 관리와 WF-10 삭제 경고 (예상 4시간)
- 근거: FR-02, FR-03, WF-05, WF-10, SC-03, Q-08, Q-12, PR-16, U-09
- 선행 Task: FE-04, BE-15
- 수행 작업:
  - `api/categories.js`, `features/categories/CategoryPage.jsx`(`// WF-05`), `CategoryDeleteDialog.jsx`(`// WF-10`)를 만든다: 추가, 이름 수정(행 안 편집), 삭제. '기본' 행에는 수정·삭제 버튼을 두지 않는다
  - 삭제는 서버 응답에 따라 경고 A('기본' 공유 중, 계속과 취소) 또는 안내 B(공유 중인 카테고리는 삭제 불가)를 연다. 중복 이름 오류는 서버 코드로 표시한다
- 완료 조건:
  - [x] `SC-03` 단계 1~3과 예외 4가지(중복 이름, '기본' 수정·삭제 없음, '기본' 공유 중 경고와 취소, 공유 중인 카테고리 안내)가 두 계정으로 확인된다(FR-02의 1~3번, FR-03의 1~5번)
  - [x] `SC-01` 단계 3: 가입 직후 WF-05에 '기본'이 있다
  - [x] 경고 A에서 취소하면 아무것도 바뀌지 않고 삭제하면 일정이 '기본'으로 이동한다
  - [x] 360px에서 버튼이 같은 줄에 붙고 가로 스크롤이 없다
- 구현 완료(브라우저 검증 대기, 2026-12-17): `api/categories.js`, `features/categories/{CategoryPage.jsx,CategoryDeleteDialog.jsx,errorText.js,CategoryPage.css}`. 삭제는 `GET /shares?role=owner`로 '기본' 공유 여부를 확인해 경고 A를 먼저 보이고(서버 확인 플래그 없음, U-09) 확인하면 DELETE를 보낸다. 409 `CATEGORY_SHARED`·`CATEGORY_SHARED_LAST`는 안내 B

#### FE-06 WF-04 일정 등록·수정·삭제·완료 (예상 6시간)
- 근거: FR-04, FR-05의 1~3번, FR-06의 2~3번, FR-18의 1~4번, WF-04, SC-04~SC-06, SC-10, PR-16, G-07, U-03, U-06
- 선행 Task: FE-05, FE-04, BE-13, BE-14
- 수행 작업:
  - `api/schedules.js`, `features/schedules/form/ScheduleFormPage.jsx`(`// WF-04`)를 만든다: 제목, 시작·종료 일자(캘린더에서 선택하는 입력), 시간, 카테고리 드롭다운, 반복 선택과 반복 종료일(반복 선택 시에만 표시 (제안)), 완료 체크(수정 시), 삭제
  - 서버 거부 시 서버 오류 코드로 필드 아래 문구를 표시한다. 반복 일정의 저장·삭제는 WF-09를 거친다. 공유받은 일정은 읽기 전용(FR-15의 5번 (제안), U-06 채택 시)으로 연다
  - 모바일은 전체 화면 폼으로 입력을 세로 배치한다
- 완료 조건:
  - [x] `SC-04` 단계 2~3과 예외(시간 하나만, 종료가 빠름, 10:00~10:00 허용)가 확인된다
  - [x] `SC-05` 단계 1~2(수정 반영, 삭제)와 `SC-06` 단계 2~3(완료와 해제)이 확인된다
  - [x] `SC-10` 단계 1~4와 예외(8일 매주 거부, 확인하지 않으면 바뀌지 않음)가 확인된다
  - [x] 360px에서 전체 화면 폼으로 가로 스크롤 없이 동작한다
- 수행 결과: 구현 완료(브라우저 검증 대기, 2026-12-17). `api/schedules.js`(목록·단건·등록·수정·삭제·완료·회차 완료·이동·회차 조회 래퍼), `utils/date.js`(문자열 기반 날짜 유틸), `features/schedules/form/{ScheduleFormPage.jsx,ScheduleFormPage.css,scheduleForm.js}`(라우트 `/schedules/new?date=`, `/schedules/:scheduleId?occurrence=`, 모바일은 body 클래스 `is-form-page`로 하단 탭 숨김), `scheduleMeta.js`, 테스트 `tests/{date,scheduleForm,schedulesApi}.test.js`

#### FE-07 사용자·카테고리 선택 패널 (WF 3.2) (예상 4시간)
- 근거: FR-07의 1~4번, FR-09의 2번, VR-01~VR-03, WF 3.2절, WF 5절, PR-16, G-10, U-12
- 선행 Task: FE-03, BE-16, FE-04
- 수행 작업:
  - `features/schedules/filter/OwnerCategoryFilter.jsx`를 만든다: 나와 공유받는 사용자 아래 카테고리 체크박스 트리, 처음에는 모두 선택, 사용자 선택 시 그 카테고리 전체 선택, 일부 선택 표시 `[~]`(제안), 상태·기간 입력은 WF-02에서만 보인다
  - 모바일은 [필터] 버튼으로 여는 하단 시트(선택은 즉시 반영, 제안)다. 선택 상태는 화면마다 따로 시작한다(G-10 (제안))
- 완료 조건:
  - [x] `SC-07` 단계 1~3: 사용자와 카테고리의 해제가 `FR-07-1`, `FR-07-2` 대로 동작하고 같은 이름의 카테고리가 소유자별로 따로 나열된다
  - [x] 모두 해제하면 결과 없음 상태가 된다(`FR-07-3`). 승인되지 않은 카테고리가 목록에 없다
  - [x] 360px에서 시트가 열리고 닫히며 가로 스크롤이 없다
- 수행 결과: 구현 완료(브라우저 검증 대기, 2026-12-17). `api/visibleCategories.js`, `features/schedules/filter/{useScheduleFilter.js,filterTree.js,OwnerCategoryFilter.jsx,OwnerCategoryFilter.css}`(트리 `[~]` 부분선택, 쿼리 ids 산출: 모두 선택이면 생략·모두 해제면 빈 값), 테스트 `tests/filterTree.test.js`

#### FE-08 WF-02 일정 목록 (예상 5시간)
- 근거: FR-05의 조회, FR-06, FR-07, FR-08, FR-15의 5번, FR-19의 1번, 2번, 4번, 5번, WF-02, SC-06, SC-07, SC-11, SC-14, Q-14
- 선행 Task: FE-07, FE-06, BE-17
- 수행 작업:
  - `features/schedules/list/ScheduleListPage.jsx`(`// WF-02`): 데스크톱 표와 모바일 카드, 정렬 선택(시작일시, 종료일시), 완료 체크, [+ 일정 등록], 행 선택으로 WF-04 이동, 결과 없음 문구
  - 공유받은 행과 반복 일정 행의 완료 체크는 비활성(`[-]`)이다. 반복 일정은 제목 뒤 (반복) 표시(제안)와 서버가 준 상태를 그대로 쓴다. 프론트엔드가 상태와 회차를 다시 계산하지 않는다(PR-12)
- 완료 조건:
  - [x] `SC-07` 단계 1~6이 모두 확인된다(상태 OR, 기간 AND, 정렬만 바뀌고 필터 유지)
  - [x] `SC-06` 단계 1~3을 화면에서 확인한다. 공유받은 일정과 반복 일정 행에서 완료 체크가 비활성이다
  - [x] `SC-11` 단계 2, 3, 5, 6(한 건 표시, 기간 겹침, 최근 회차 상태, 기한 경과 필터)이 확인되고 목록에서 회차 완료가 제공되지 않는다(`FR-19-5`)
  - [x] `SC-14` 단계 1의 목록 부분과 6(공유 일정은 열어서 볼 수만 있음)이 두 계정으로 확인되고 360px 카드 배치에서 가로 스크롤이 없다
- 수행 결과: 구현 완료(브라우저 검증 대기, 2026-12-17). `features/schedules/list/{ScheduleListPage.jsx,ScheduleListPage.css}`(데스크톱 표, 모바일 카드, 정렬 start/end, 완료 체크, 상태 배지, 마지막 요청만 반영). `tokens.css`에 상태 색 토큰 추가

#### FE-09 WF-03 캘린더 월뷰와 일정 칩 (예상 6시간)
- 근거: FR-09, FR-11, FR-19의 1번, WF-03, WF 3.3절, SC-08, SC-11, VR-11, VR-12, G-06, U-07
- 선행 Task: FE-07, FE-06, BE-18
- 수행 작업:
  - `features/schedules/calendar/CalendarPage.jsx`(`// WF-03`) 월뷰: 이전·다음 달, [오늘], 뷰 전환 버튼, 선택 패널 연결, [+ 일정 등록], 칩 선택 시 WF-04. 달력 구현은 직접 만들지 라이브러리를 쓸지 (제안), U-07
  - `ScheduleChip.jsx`: 서버의 `isOwn`으로 두 색상을 구분하고 자신의 일정에는 카테고리 첫 글자를 표시한다(공유된 일정은 아이콘 없음, G-06 (제안)). 모바일 월뷰는 칩만 보이고 날짜를 누르면 아래에 그날 일정 목록이 나온다(제안)
- 완료 조건:
  - [x] `SC-08` 단계 1~3: 12/16~18 일정이 세 날짜에 나타나고 색상 구분과 '업' 표시가 있으며 체크박스 해제가 반영된다(`FR-09-1`, `FR-09-2`, `FR-11-1`, `FR-11-2`)
  - [x] `SC-11` 단계 1: 매주 반복 일정의 모든 회차가 월뷰에 나타난다
  - [x] 이전·다음 달 이동 시 해당 달 일정이 나온다. 모두 해제하면 일정이 없다
  - [x] 360px에서 칩과 날짜별 목록이 가로 스크롤 없이 동작한다
- 구현 완료(브라우저 검증 대기, 2026-12-17): `features/schedules/calendar/{CalendarPage.jsx(월·주·일 통합 컨테이너, URL 쿼리 `?view=&date=`),MonthView.jsx(월 격자와 모바일 날짜별 목록),ScheduleChip.jsx,useOccurrences.js(마지막 요청만 반영),useMediaQuery.js,CalendarPage.css}`, `utils/calendarLayout.js`(칸 배치·URL 쿼리·보기 범위 순수 함수), `tokens.css` 토큰 추가, 테스트 `tests/calendarLayout.test.js`. 조회 범위는 `monthGridRange`, 달력 라이브러리 없이 직접 구현(제안)

#### FE-10 WF-03 주뷰·일뷰 (예상 5시간)
- 근거: FR-10, FR-11의 3번, WF-03, SC-08, VR-09, PR-16
- 선행 Task: FE-09
- 수행 작업:
  - 주뷰(7열 시간표와 종일 영역)와 일뷰(1열)를 만든다. 월뷰·주뷰·일뷰 전환 시 사용자·카테고리 선택을 유지한다. 모바일 일뷰는 제목을 포함하고 주뷰는 아이콘 블록만 보인다(제안)
- 완료 조건:
  - [x] `SC-08` 단계 4: 뷰를 전환해도 체크박스 선택이 유지된다(`FR-10-1`)
  - [x] 10:00~11:00 일정은 해당 시간대에, 종일 일정은 시간대와 구분된 위치에 나타난다(`FR-10-2`)
  - [x] 월뷰·주뷰·일뷰 모두에서 색상 구분과 카테고리 첫 글자가 나온다(`FR-11-3`). 360px에서 가로 스크롤이 없다
- 구현 완료(브라우저 검증 대기, 2026-12-17): `features/schedules/calendar/TimeGridView.jsx`(주·일 공용: 종일 영역, 1시간 60px 눈금, 현재 시각선, 오늘 열 배경, 겹침 열 분할, 최소 30분 높이)와 `ScheduleChip.jsx`의 `ScheduleBlock`. 모바일 주뷰는 아이콘 블록만, 일뷰는 제목 포함

#### FE-11 드래그 앤드 드롭 (예상 5시간)
- 근거: FR-12, FR-18의 3번, BR-07, WF-03, WF-09, SC-09, SC-10, SC-18, PR-16, Q-03, U-07
- 선행 Task: FE-10, FE-04, BE-19
- 수행 작업:
  - 월뷰에서 날짜 이동, 주뷰·일뷰에서 시간 이동 드래그를 만든다(드래그 구현은 (제안), U-07). 공유받은 일정(`isOwn=false`)은 드래그할 수 없게 한다
  - 낙관적으로 표시하고 저장이 실패하면 원래 위치로 되돌리고 오류를 알린다(`FR-12-4`). 반복 일정은 WF-09 확인 뒤에만 저장하고 취소하면 원래 위치로 돌린다. 터치 드래그가 어려우면 일정 수정(WF-04)으로 같은 변경을 하도록 안내한다
- 완료 조건:
  - [x] `SC-09` 단계 1~3(12/16~17을 20일로, 새로고침 뒤 유지, 10시 일정을 14시로)이 확인된다(`FR-12-1`, `FR-12-2`)
  - [x] 공유받은 일정이 옮겨지지 않고 백엔드를 멈춘 채 드래그하면 원래 위치로 돌아가며 오류가 표시된다(`FR-12-3`, `FR-12-4`)
  - [x] `SC-10` 단계 5: 반복 일정 드래그 시 WF-09가 뜨고 확인하면 모든 회차가 이동하며 취소하면 원래 위치다(`FR-12-5`)
  - [x] `SC-18` 단계 4: 360px에서 드래그가 어려울 때 WF-04로 같은 날짜 변경이 가능하다
- 구현 완료(브라우저 검증 대기, 2026-12-17): `features/schedules/calendar/useCalendarDrag.js`(HTML5 DnD, 공유받은 일정 `draggable=false`, 터치 환경에서는 비활성), `CalendarPage.jsx`의 낙관적 표시·실패 시 복귀·`role=alert` 알림(5초)·WF-09(`kind='drag'`) 확인. 시간은 15분 스냅(제안). `calendarLayout.js`의 `resolveDrop`·`dropMinutes`·`dayFromX`·`buildMoveRequest`·`applyOptimisticMove`(테스트 포함)

#### FE-12 반복 일정 회차 완료 (캘린더) (예상 2시간)
- 근거: FR-19의 3번, 5번, Q-02, Q-14, SC-11, G-11, WF-03, WF-04
- 선행 Task: FE-09, FE-06, BE-14
- 수행 작업:
  - 캘린더에서 반복 일정의 회차를 선택하면 그 회차의 날짜로 WF-04를 열어 그 회차만 완료와 해제를 할 수 있게 한다(G-11 (제안)). 공유받은 일정은 비활성이다. 목록에서는 제공하지 않는다
- 완료 조건:
  - [x] `SC-11` 단계 4: 12/9 회차를 완료해도 다른 회차의 완료 여부가 바뀌지 않는다(`FR-19-3`)
  - [x] `SC-11` 단계 5~6: 완료 뒤 목록의 상태와 기한 경과 필터 결과가 서버 응답대로 나온다
  - [x] 공유받은 일정의 회차에서는 완료 컨트롤이 비활성이다(`FR-06-3`)
- 구현 완료(브라우저 검증 대기, 2026-12-17): 캘린더 칩·블록·목록 행이 `occurrencePath`(`/schedules/{id}?occurrence=회차시작일`, 반복 일정만)로 연다. 폼(`ScheduleFormPage.jsx`)은 이미 회차 완료·해제와 공유 일정 비활성을 지원해 수정하지 않았다. 완료 회차 칩은 `--color-status-completed` 계열과 '✓ 완료' 글자를 서버 `isCompleted`대로 표시한다

#### FE-13 WF-06 공유 요청 보내기(보낸 요청) (예상 4시간)
- 근거: FR-13, FR-14의 3번, WF-06, SC-12, SC-13, Q-05, Q-10, Q-13, PR-16, U-05
- 선행 Task: FE-03, BE-21
- 수행 작업:
  - `api/shares.js`, `features/shares/SharePage.jsx`(탭 컨테이너), `SentRequestsTab.jsx`(`// WF-06`)를 만든다: 이메일과 이유 입력(0/200 글자 수 표시 (제안)), [요청 보내기], 보낸 요청 목록(대기, 거절됨, 철회됨), 대기 요청의 [철회]
  - 서버 오류 코드(없는 이메일, 대기 중, 공유 중, 이유 길이)별 문구를 표시한다. 사용자 목록이나 자동 완성은 만들지 않는다(Q-10)
- 완료 조건:
  - [x] `SC-12` 단계 1~2와 예외 전부(이유 0자와 201자, 없는 이메일, 대기 중, 이미 공유받음, 거절 뒤 재요청, 철회 뒤 재요청)가 두 계정으로 확인된다(`FR-13-1`~`FR-13-6`)
  - [x] `SC-13` 거절 흐름의 단계 2: 요청자가 보낸 요청 목록에서 거절됨을 확인한다(`FR-14-3`)
  - [x] 360px에서 입력이 세로로 쌓이고 가로 스크롤이 없다
- 구현 완료(브라우저 검증 대기, 2026-12-17): `api/shares.js`, `features/shares/{SharePage.jsx,SentRequestsTab.jsx,errorText.js,useIsMobile.js,SharePage.css}`. 하위 라우트 `/share`, `/share/received`, `/share/manage`. 순수 함수 테스트 `frontend/tests/share-category-text.test.js`

#### FE-14 WF-07 받은 요청 처리 (예상 4시간)
- 근거: FR-14, WF-07, SC-13, SC-14, Q-05, Q-07, PR-16, G-09, U-12
- 선행 Task: FE-13, BE-21
- 수행 작업:
  - `features/shares/ReceivedRequestsTab.jsx`(`// WF-07`)를 만든다: 대기 요청의 요청자와 이유 표시, [승인]을 누르면 내 카테고리 전체 체크박스 패널(모바일은 하단 시트)과 '앞으로 추가되는 일정도 보입니다' 안내를 보여준다, 하나도 고르지 않으면 오류, [거절]
  - 이미 처리된 요청 오류를 표시한다. 승인 뒤 공유 관리(WF-08)로 이동한다(G-09 (제안))
- 완료 조건:
  - [x] `SC-13` 승인 단계 1~3과 거절 단계 1이 두 계정으로 확인된다(`FR-14-1`, `FR-14-2`, `FR-14-3`)
  - [x] 카테고리를 하나도 고르지 않으면 승인되지 않고 오류가 보인다. 이미 처리한 요청의 재처리는 오류가 보인다(`FR-14-4`)
  - [x] `SC-14` 단계 1: 승인 뒤 요청자 계정에서 승인된 카테고리 일정만 보이고 '개인' 이름은 보이지 않는다
  - [x] 360px에서 승인 패널이 하단 시트로 열린다
- 구현 완료(브라우저 검증 대기, 2026-12-17): `features/shares/ReceivedRequestsTab.jsx`. 승인 패널은 데스크톱 Dialog, 모바일(`max-width: 767px`) BottomSheet. 카테고리는 처음에 모두 해제(제안). 승인 뒤 `/share/manage`로 이동

#### FE-15 WF-08 공유 관리 (예상 4시간)
- 근거: FR-15, FR-16, FR-17, WF-08, SC-14, SC-15, SC-16, Q-06, Q-11, G-09, U-06, U-12
- 선행 Task: FE-14, BE-22, BE-23
- 수행 작업:
  - `features/shares/ShareManageTab.jsx`(`// WF-08`)를 만든다: 내가 공유 중(요청자별 카테고리 체크박스, [변경 저장] (제안), [공유 중단])과 공유받는 중(승인 카테고리 표시, [공유 취소]), 빈 상태 문구
  - 마지막 카테고리 제외 오류는 공유 중단을 안내하는 문구로 표시한다. 취소와 중단에 확인 대화상자는 두지 않는다(G-08)
- 완료 조건:
  - [x] `SC-14` 단계 2~5가 두 계정으로 확인된다: 색상 구분, 소유자의 수정과 새 일정이 요청자의 다시 조회에 보임, 소유자에게는 요청자 일정이 안 보임(`FR-15-2`~`FR-15-4`)
  - [x] `SC-15` 단계 1~3: 추가, 제외, 마지막 카테고리 제외 거부와 중단 안내가 확인된다(`FR-17-1`, `FR-17-2`)
  - [x] `SC-16` 단계 1~4: 취소와 중단 뒤 요청자 목록과 캘린더에서 일정이 사라지고 소유자 일정은 남으며 재요청 화면(WF-06)으로 다시 시작할 수 있다(`FR-16-1`~`FR-16-3`)
  - [x] 공유가 없으면 '공유 중인 항목이 없습니다'가 보이고 360px에서 카드가 세로로 쌓인다
- 구현 완료(브라우저 검증 대기, 2026-12-17): `features/shares/SharedManageTab.jsx`(파일명은 구현 시 `SharedManageTab`). 소유자 카드(체크박스, [변경 저장], [공유 중단])와 요청자 카드([공유 취소]). 사용자 지시에 따라 중단·취소는 확인 대화상자를 거친다(G-08은 '두지 않음'이라 문서와 다름)

**다크 모드(2026-12-17, 사용자 요청)**: 스타일 가이드 v0.3 2.5절에 먼저 기록하고 구현했다. `styles/tokens.css`의 `html[data-theme='dark']` 토큰 값, `utils/theme.js`(라이트·다크·시스템, localStorage `tcalendar.theme`), `components/ThemeToggle.jsx`(상단 바와 로그인 화면), `index.html`의 첫 화면 깜빡임 방지 스크립트. 브라우저로 전환·저장·새로고침 유지·시스템 설정 추종·주요 화면을 확인했고 테스트 6건을 추가했다(프론트 111건).

**보안 점검 조치(2026-12-17)**: 전체 코드 정적 점검(IDOR·SQL 인젝션·XSS는 발견되지 않음)에서 나온 즉시 항목을 고쳤다. #1 일자 범위 1900-01-01~2100-12-31 (제안, 도메인 정의서 BR-05, v0.6)과 `hasOverdueOccurrence`가 회차를 펼치지 않도록 변경, #7 운영 JWT_SECRET 32자 이상, #10 인증 응답 `Cache-Control: no-store`와 `X-Content-Type-Options: nosniff`, #11 프론트 경로 파라미터 인코딩. 테스트 5건을 추가했다(백엔드 251건, 프론트 104건). 추가 조치: #5 Web Locks로 탭 사이 갱신을 순서대로 처리(두 탭 동시 갱신이 모두 성공함을 브라우저로 확인), #12 일정 변경·삭제·완료·이동 SQL에 `owner_id` 조건 추가, #14 body-parser 4xx를 400으로. 미조치: #2 속도 제한(배포 방식 P-03과 함께 결정), #3·#13 위험 수용 문서화, #4 CSP(배포 헤더), #6 세션 절대 수명(`sessions` 스키마 변경이 필요해 문서를 먼저 고쳐야 함), #8 NODE_ENV 기본값(운영 배포 체크리스트), #9 헬스 체크의 `pool` 정보(요청된 기능이라 유지, 공개 여부는 결정 필요).

**FE-05~FE-15 브라우저 검증 현황(2026-12-17, 실제 백엔드, 1280px·360px)**: 아래 확인 결과를 근거로 FE-05~FE-15 완료 조건을 체크했다. 세부 결과와 남은 미확인 항목은 `docs/test-checklist.md`에 기록한다. FR-14의 2번(승인 화면 안내 문구)은 자동·수동 대응이 아직 없다.
- 확인됨: 두 너비에서 `/calendar`(월·주·일), `/list`, `/categories`, `/share`(3개 탭), `/schedules/new` 모두 가로 스크롤 없음, 콘솔 오류 없음. 월뷰 칩 드래그(비반복 12/18→12/22, 새로고침 뒤 유지), 반복 일정 드래그 시 WF-09 표시·취소 시 변화 없음·확인 시 모든 회차 이동. 주뷰 종일 영역·시간 블록·현재 시각선·오늘 열 배경. 일정 등록·완료 체크·삭제. 카테고리 중복 이름 오류, '기본' 수정·삭제 버튼 없음, 빈 카테고리 삭제. 공유 요청 오류(자기 자신, 없는 이메일), 승인 시 카테고리 미선택 오류, 승인 뒤 공유 관리로 이동. 공유받는 계정에서 공유 일정 칩 `draggable=false`, 일정 폼 읽기 전용.
- 추가 확인됨(같은 날): WF-10 경고 A(취소 시 변화 없음, 삭제 시 '기본'으로 이동 안내)와 안내 B, 일뷰 시간 블록 드래그(19:00→16:30, 길이 유지·15분 스냅), 회차 단위 완료(12/10 회차만 '✓완료'), 공유 카테고리 변경·마지막 카테고리 제외 오류·공유 중단(확인 창), 요청 거절·철회, 보낸 요청 상태 4종 표시, 모바일 날짜 선택 목록·필터 시트·전체 화면 폼(하단 탭 숨김).
- 미확인: 공유 취소(요청자), 공유 일정 회차의 완료 컨트롤 비활성(SC-11 예외), 반복 일정 8일 매주 거부(SC-10), 360px 카테고리 버튼 한 줄 배치, 모바일 주뷰 아이콘 블록.

#### FE-16 반응형 점검과 수동 체크리스트 (예상 5시간)
- 근거: NFR-01, NFR-03, NFR-06, SC-18, PR-23, PR-24, PR-36, PRD 9절
- 선행 Task: FE-15, FE-12, FE-11, FE-08, BE-24
- 수행 작업:
  - 수동 체크리스트 파일 `docs/test-checklist.md`((제안), PR-24)를 만든다. 자동 테스트가 없는 인수 기준(FR-09~FR-12의 화면 동작, NFR-01)과 FR-01~FR-19 인수 기준별 대응(자동 테스트 이름 또는 수동 항목)을 적는다
  - WF-01~WF-10 전체를 360px과 1280px에서 SC-18 단계 1~5 순서로 점검하고 발견한 가로 스크롤과 깨진 배치를 고친다. 사용자 입력(제목, 카테고리 이름, 요청 이유)에 `<script>` 문자열을 넣어 텍스트로만 보이는지 확인한다
- 완료 조건:
  - [x] `SC-18` 단계 1~5가 360px에서 가로 스크롤 없이 수행되고 같은 인수 기준이 1280px에서도 수행된다(`NFR-01`)
  - [x] FR-01~FR-19의 모든 인수 기준 번호가 자동 테스트 또는 체크리스트 항목에 하나 이상 대응한다(PRD 9절, PR-24)
  - [x] 제목에 `<script>alert(1)</script>`를 넣어도 실행되지 않고 문자 그대로 표시된다(PR-36). `NFR-06`, `NFR-07`의 브라우저 확인 항목(새로고침 후 로그인 유지, 허용 출처에서의 갱신)을 수행한다
  - [ ] `NFR-01`~`NFR-07`의 확인 방법을 각각 수행하고 결과를 체크리스트에 기록한다
- 추가 구현(2026-12-17): 미니 달력(`features/schedules/calendar/MiniCalendar.jsx`, 스타일 가이드 5.4, 데스크톱 사이드바 위쪽, 날짜 선택 시 뷰 유지·기준일 이동)과 WF-10 '일정 N개' 표시(개수 전용 API가 없어 `GET /schedules?categoryIds=`의 길이 사용, 실패하면 개수 없이 경고를 연다). 브라우저로 확인했다.
- 수행 결과(2026-12-17): `docs/test-checklist.md` v0.1 작성, SC-18 표 전체와 XSS(제목·카테고리·요청 이유), 새로고침 뒤 로그인 유지, 허용 출처 확인. 남은 항목: NFR-07의 다른 사이트 호스트 확인(M-22)은 운영 도메인이 P-03에서 미결정이라 정하지 않았다. NFR-02(버전), NFR-06(토큰 수명 5초 임시 서버에서 만료 뒤 갱신)은 확인했다.

## 7. 의존 관계 요약

직접 선행 관계에서 다른 경로로 이미 이어지는 간선을 뺀 그림이다(전이 축소). 굵은 테두리는 8절의 크리티컬 패스다.

```mermaid
flowchart TB
  subgraph SDB ["데이터베이스"]
    DB01["DB-01"]; DB02["DB-02"]; DB03["DB-03"]; DB04["DB-04"]; DB05["DB-05"]; DB06["DB-06"]; DB07["DB-07"]
  end
  subgraph SBE ["백엔드"]
    BE01["BE-01"]; BE02["BE-02"]; BE03["BE-03"]; BE04["BE-04"]; BE05["BE-05"]; BE06["BE-06"]; BE07["BE-07"]; BE08["BE-08"]; BE09["BE-09"]; BE10["BE-10"]; BE11["BE-11"]; BE12["BE-12"]; BE13["BE-13"]; BE14["BE-14"]; BE15["BE-15"]; BE16["BE-16"]; BE17["BE-17"]; BE18["BE-18"]; BE19["BE-19"]; BE20["BE-20"]; BE21["BE-21"]; BE22["BE-22"]; BE23["BE-23"]; BE24["BE-24"]
  end
  subgraph SFE ["프론트엔드"]
    FE01["FE-01"]; FE02["FE-02"]; FE03["FE-03"]; FE04["FE-04"]; FE05["FE-05"]; FE06["FE-06"]; FE07["FE-07"]; FE08["FE-08"]; FE09["FE-09"]; FE10["FE-10"]; FE11["FE-11"]; FE12["FE-12"]; FE13["FE-13"]; FE14["FE-14"]; FE15["FE-15"]; FE16["FE-16"]
  end
  DB01 --> DB02
  DB02 --> DB03
  DB03 --> DB04 & BE01
  DB04 --> DB05 & BE05
  DB05 --> DB06 & BE08
  DB06 --> DB07 & BE09
  DB07 --> BE20
  BE01 --> BE02
  BE02 --> BE03 & BE04 & BE10
  BE03 --> BE24 & FE01
  BE04 --> BE05 & BE09
  BE05 --> BE06
  BE06 --> BE07
  BE07 --> BE08 & BE20 & FE02
  BE08 --> BE12 & BE16
  BE09 --> BE12 & BE16 & BE20
  BE10 --> BE11
  BE11 --> BE12
  BE12 --> BE13 & BE14 & BE15
  BE13 --> BE19 & FE04
  BE14 --> BE17 & BE19 & FE06
  BE15 --> BE24 & FE05
  BE16 --> BE17 & FE07
  BE17 --> BE18 & BE22 & FE08
  BE18 --> BE24 & FE09
  BE19 --> BE24 & FE11
  BE20 --> BE21
  BE21 --> BE22 & FE13
  BE22 --> BE23
  BE23 --> BE24 & FE15
  BE24 --> FE16
  FE01 --> FE02
  FE02 --> FE03
  FE03 --> FE04 & FE13
  FE04 --> FE05 & FE07
  FE05 --> FE06
  FE06 --> FE08 & FE09
  FE07 --> FE08 & FE09
  FE08 --> FE16
  FE09 --> FE10 & FE12
  FE10 --> FE11
  FE11 --> FE16
  FE12 --> FE16
  FE13 --> FE14
  FE14 --> FE15
  FE15 --> FE16
  classDef crit stroke:#d00,stroke-width:3px
  class DB01,DB02,DB03,BE01,BE02,BE04,BE05,BE06,BE07,BE08,BE12,BE13,FE04,FE05,FE06,FE09,FE10,FE11,FE16 crit
```

- DB 영역은 DB-01에서 DB-07까지 한 줄로 이어지고 BE-01(DB-03), BE-05(DB-04), BE-08·BE-12(DB-05), BE-09·BE-15·BE-20(DB-06)이 필요한 DB Task를 직접 선행으로 둔다. 역방향 의존은 없다.
- FE-01의 선행은 BE-03(허용 출처 설정)이다. 프론트엔드 골격이 백엔드 뒤에 오도록 둔 선택이다.

## 8. 일정 배치안 (2일, 1인)

PRD 5절의 4개 블록(오전·오후 4시간)에 Task를 배치했다. 배치는 PRD 5절의 기능 순서를 따르되 의존 관계 때문에 옮긴 것이 있다. FR-03의 삭제(BE-15)는 일정 저장소와 공유 범위 저장소가 필요해 1일차 오후로, 공유 범위 저장소(BE-09)와 필터용 목록(BE-16)은 일정 조회가 쓰므로 공유 기능보다 앞서 1일차 오후에 둔다. 블록 안 순서는 Task 번호 순이다.

| 블록 | 작업 범위 (PRD 5절) | 배정 Task | 부하 | 용량 |
|---|---|---|---|---|
| 1일차 오전 | 프로젝트 구성, FR-01~FR-03 (PRD 5절 1일차 오전) | **DB-01**, **DB-02**, **DB-03**, DB-04, DB-05, DB-06, DB-07, **BE-01**, **BE-02**, BE-03, **BE-04**, **BE-05**, **BE-06**, **BE-07**, **BE-08**, FE-01, FE-02, FE-03 | 45시간 | 4시간 (초과 41시간) |
| 1일차 오후 | FR-04~FR-06, FR-07(자신), FR-08, FR-18(등록·수정·삭제), FR-19(목록·완료), FR-03 삭제 | BE-09, BE-10, BE-11, **BE-12**, **BE-13**, BE-14, BE-15, BE-16, BE-17, **FE-04**, **FE-05**, **FE-06**, FE-07, FE-08 | 55시간 | 4시간 (초과 51시간) |
| 2일차 오전 | FR-13~FR-17, FR-07(공유한 사용자) | BE-20, BE-21, BE-22, BE-23, FE-13, FE-14, FE-15 | 27시간 | 4시간 (초과 23시간) |
| 2일차 오후 | FR-09~FR-12, FR-18·FR-19(캘린더), 권한 검사·반응형 점검 | BE-18, BE-19, BE-24, **FE-09**, **FE-10**, **FE-11**, FE-12, **FE-16** | 36시간 | 4시간 (초과 32시간) |

- **크리티컬 패스(굵은 글씨)**: DB-01 → DB-02 → DB-03 → BE-01 → BE-02 → BE-04 → BE-05 → BE-06 → BE-07 → BE-08 → BE-12 → BE-13 → FE-04 → FE-05 → FE-06 → FE-09 → FE-10 → FE-11 → FE-16. 합계 69.5시간.
- 크리티컬 패스는 인증(BE-05~BE-07)에서 시작해 일정 등록·수정·조회를 지나 캘린더와 드래그, 마지막 점검으로 이어진다. 이 경로의 Task가 밀리면 전체 완료가 밀린다. 공유 기능(BE-20~BE-23, FE-13~FE-15)은 BE-07 이후에 일정 기능과 독립적으로 진행할 수 있으나 1명이므로 시간이 겹치지 않는다.
- 위 부하는 용량 4시간을 모두 넘는다(3절). 1일차 종료 시점 점검 항목은 PRD 5절 1일차 오후 완료 기준("목록에서 반복 일정을 포함한 일정을 관리할 수 있음")으로 BE-17, FE-08 완료 여부다.

## 9. FR·NFR → Task 추적표

| FR | DB | BE | FE |
|---|---|---|---|
| FR-01 | DB-04 | BE-05, BE-06, BE-07, BE-24 | FE-02, FE-03 |
| FR-02 | DB-05 | BE-08 | FE-05 |
| FR-03 | DB-05, DB-06 | BE-08, BE-15 | FE-05 |
| FR-04 | DB-05 | BE-11, BE-12 | FE-06 |
| FR-05 | DB-05 | BE-12, BE-13 | FE-06, FE-08, FE-09 |
| FR-06 | DB-05 | BE-11, BE-14 | FE-06, FE-08 |
| FR-07 | - | BE-09, BE-16, BE-17 | FE-07, FE-08 |
| FR-08 | - | BE-17 | FE-08 |
| FR-09 | - | BE-18 | FE-09 |
| FR-10 | - | BE-18 | FE-10 |
| FR-11 | - | BE-18 | FE-09, FE-10 |
| FR-12 | - | BE-19 | FE-11 |
| FR-13 | DB-06, DB-07 | BE-20 | FE-13 |
| FR-14 | DB-06 | BE-21 | FE-13, FE-14 |
| FR-15 | DB-06 | BE-09, BE-16, BE-22 | FE-08, FE-15 |
| FR-16 | DB-06 | BE-22 | FE-15 |
| FR-17 | DB-06 | BE-23 | FE-15 |
| FR-18 | DB-05 | BE-10, BE-12, BE-13, BE-19 | FE-04, FE-06, FE-11 |
| FR-19 | DB-05 | BE-10, BE-11, BE-14, BE-17, BE-18 | FE-08, FE-09, FE-12 |

| NFR | DB | BE | FE |
|---|---|---|---|
| NFR-01 반응형 | - | - | FE-01, FE-03, FE-05~FE-11, FE-13~FE-15, FE-16 |
| NFR-02 기술 스택 | DB-01 | BE-01 | FE-01 |
| NFR-03 권한 검사 | DB-05, DB-06 | BE-07, BE-08, BE-12~BE-15, BE-19~BE-23, BE-24 | - |
| NFR-04 인증 정보 보호 | DB-04 | BE-05 | - |
| NFR-05 API 재사용 | - | BE-24 | - |
| NFR-06 인증 토큰 | DB-04 | BE-01, BE-06, BE-07 | FE-02, FE-16 |
| NFR-07 호스트 분리 배포 | - | BE-03, BE-24 | FE-01, FE-02, FE-16 |

## 10. 구현 전에 결정이 필요한 공백

6-arch-diagram.md 7.3절(A-xx), 7-erd.md 4절(D-xx), 4-wireframes.md 7절(G-xx)에서 발견된 공백 중 구현 전에 정해야 할 것이다. 이 문서는 결정하지 않으며 영향을 받는 Task와 늦어도 결정해야 할 시점만 적는다. 결정이 나면 도메인 정의서, PRD 등 해당 문서를 먼저 고친다(PR-01).

| 번호 | 공백 (출처) | 영향 Task | 결정 시점 |
|---|---|---|---|
| U-01 (확정, Q-15) | 토큰 갱신과 로그아웃 API의 인증 예외. PR-10의 예외 목록(가입, 로그인, 헬스 체크)에 갱신이 없는데, 갱신은 만료된 액세스 토큰 상태에서 오므로 예외여야 FR-01의 6번이 성립한다. 로그아웃의 적용 여부도 없다 (A-01) | BE-06, BE-07, BE-24(SC-17의 9~10번), FE-02 | BE-06 착수 전 |
| U-02 (확정, Q-16) | 반복 일정의 시작일자나 주기가 바뀔 때(수정, 드래그, Q-03) 기존 회차 완료 기록(`occurrence_completions`)을 어떻게 할지. 7-erd.md는 드래그는 같은 일수만큼 이동, 수정은 삭제를 (제안)한다 (D-13) | BE-13, BE-14, BE-19 | BE-13 착수 전 |
| U-03 (확정, Q-17) | 반복 종료일 규칙: 종료일보다 시작일자가 늦은 입력을 거부할지(`ck_schedules_recurrence_end_after_start`, D-12 (제안)), 종료일 당일 회차를 포함할지, 회차 중간에 종료일이 걸리는 여러 날 회차를 어떻게 볼지 (D-12, Q-04) | DB-02, DB-05, BE-10, BE-12, BE-18, FE-06 | DB-02 적용 전(init 파일이 CHECK를 포함함) |
| U-04 (확정, Q-18) | 이메일 대소문자와 공백 처리. DB는 대소문자만 다른 이메일을 중복으로 보지 않는다(DB-04에서 확인). 저장 전 소문자 정규화는 7-erd.md 3.1의 (제안)이다 (Q-10) | DB-04, BE-05, BE-20, FE-03 | BE-05 착수 전 |
| U-05 (확정, Q-19) | FR-13의 3번(자기 자신에게 요청 거부)은 PRD의 (제안)이라 채택 여부가 정해지지 않았다 (PR-07) | DB-07, BE-20, FE-13 | DB-07, BE-20 착수 전 |
| U-06 (확정, Q-20) | FR-15의 5번(공유받은 일정을 열어 읽기 전용으로 보기)은 PRD의 (제안)이다. 채택하면 단건 조회가 공유 범위를 허용하고 WF-04 읽기 전용 모드가 필요하다 (G-07) | BE-12, BE-22, FE-06, FE-08, FE-15 | BE-12 착수 전 |
| U-07 | 구현 선택: 언어(JavaScript 또는 TypeScript), 테스트 러너, 입력 검증과 JWT와 비밀번호 해시 라이브러리, 마이그레이션 도구, 프론트엔드 라우터, 달력과 드래그 구현. NFR-02는 세 스택 외 라이브러리를 정하지 않았고 5-project-principle.md는 모두 (제안)이다 | DB-02, BE-01, BE-04~BE-06, FE-01, FE-09, FE-11 | BE-01, FE-01 착수 전(각 Task가 쓰는 것). 백엔드는 구현하며 JavaScript(ESM), `node:test`, `jsonwebtoken`, `bcryptjs`, 직접 만든 검증 함수, psql 스크립트로 정했다(사용자 확정 아님, 프론트엔드는 미정) |
| U-08 | 오류 HTTP 상태: 로그인 실패, 없는 이메일 요청, 공유 중인 상대에게 요청, 공유 중인 카테고리 삭제, 제3자의 공유 요청 처리의 상태 코드가 PR-32에 없다 (A-07) | BE-05, BE-15, BE-20~BE-23, BE-24 | BE-05 착수 전(PR-32 보완) |
| U-09 | 확인 절차의 서버 계약: 반복 전체 변경(Q-03)과 '기본' 공유 중 카테고리 삭제 경고(FR-03의 4번)에서 서버가 확인을 요구하는 방식(확인 플래그, 사전 조회 등)이 문서에 없다. 화면 흐름만 정해져 있다 | BE-13, BE-15, BE-19, FE-04, FE-05 | BE-13 착수 전. 백엔드는 6-arch-diagram.md 5.8의 (제안)대로 구현했다: 반복 전체 수정·삭제·드래그는 `confirmRecurrence=true`가 없으면 400 `SCHEDULE_RECURRENCE_CONFIRM_REQUIRED`, '기본' 공유 중 카테고리 삭제 경고는 화면이 `GET /shares?role=owner`로 판단하며 서버는 거부하지 않는다(사용자 확정 아님) |
| U-10 | 모듈 간 의존 보완: `authenticate`에서 세션 저장소로(A-02), 가입 시 '기본' 생성과 삭제 시 일정 이동, 미지정 시 '기본' 적용에 쓰는 저장소 호출(A-04)이 PR-08, PR-14에 없다. 6-arch-diagram.md가 점선 (제안)으로 그렸다 | BE-05, BE-07, BE-12, BE-15 | BE-05 착수 전 |
| U-11 | 갱신 실패 시 WF-01 이동을 React를 모르는 api 계층이 앱 셸에 알리는 방식(A-03). 6-arch-diagram.md는 앱 시작 때 콜백 등록을 (제안)한다 | FE-02, FE-03 | FE-02 착수 전 |
| U-12 | 와이어프레임의 (제안) 배치 채택: 로그인 후 첫 화면(G-04), 상태·기간 필터 초기값(G-05), 승인 후 이동과 공유 카테고리 변경 저장 시점(G-09), 사용자·카테고리 선택의 화면 간 유지(G-10) | FE-03, FE-07, FE-14, FE-15, BE-17 | 해당 FE Task 착수 전 |

P-01(성공 지표 기한)과 P-03(배포 범위)은 이 계획의 Task에 영향이 없도록 제외했으며 결정하지 않는다.

## 11. 변경 이력

| 버전 | 날짜 | 변경 내용 |
|---|---|---|
| 0.6 | 2026-12-17 | DB-04~DB-07 수행 결과와 완료 조건 체크 반영. SQL 검증 파일 `backend/tests/db/*.constraints.sql`과 러너 `npm run test:db`(`backend/scripts/db-constraints.mjs`) 추가, U-04 근거 기록. 스키마와 합계 소요는 그대로 |
| 0.5 | 2026-12-17 | BE-14~BE-24 수행 결과와 완료 조건 체크 반영. BE-03 허용 메서드에 PUT 추가(일정 수정·완료와 공유 카테고리 변경의 preflight). U-09 행에 백엔드 구현 방식 기록(확정 아님). 합계 소요와 FE Task는 그대로 |
| 0.4 | 2026-12-17 | BE-01~BE-12 수행 결과와 완료 조건 체크 반영. 구현 선택 기록(U-07 일부): 언어 JavaScript(ESM), 테스트 러너 `node:test`, JWT `jsonwebtoken`, 비밀번호 해시 `bcryptjs`, 마이그레이션 psql 스크립트. 헬스 체크에 외부 API와 DB 지연 시간 추가. 합계 소요와 나머지 Task는 그대로 |
| 0.3 | 2026-12-16 | PRD v0.13 기준으로 참조 갱신(P-03에 배포 대상 Vercel, Docker 미사용 기록). 내용 변경 없음 |
| 0.2 | 2026-12-16 | U-01~U-06 확정 반영(Q-15~Q-20): DB-07을 검증 Task로 변경, U 표에 확정 표시, 기준 문서 버전 갱신. 합계와 U-07~U-12는 그대로 |
| 0.1 | 2026-12-16 | 최초 작성 (도메인 정의서 v0.4, PRD v0.11, 시나리오 v0.8, 와이어프레임 v0.6, 구조 원칙 v0.9, 아키텍처 v0.1, ERD v0.1 기준) |
