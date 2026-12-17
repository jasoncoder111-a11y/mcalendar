# TCalendar

인증된 사용자가 카테고리별로 일정을 관리하고, 상대에게 공유를 요청해 승인받은 카테고리의 일정을 함께 보는 일정관리 웹 앱이다.
기술 스택: 프론트엔드 React 19(빌드 도구 Vite), 백엔드 Node.js 26 + Express, 데이터베이스 PostgreSQL 17. 웹 우선, 모바일은 반응형 웹으로만 지원한다.

## 문서 목록

작업 전에 관련 문서를 먼저 읽는다. 문서 안의 규칙은 번호(FR, BR, ST, SH, VR, NFR, Q, SC, WF)로 서로 참조한다.

| 문서 | 내용 | 읽을 때 |
|---|---|---|
| [docs/1-domain-definition.md](docs/1-domain-definition.md) | 도메인 정의서: 용어, 엔티티, 비즈니스 규칙(BR), 상태(ST), 공유 상태 전이(SH), 조회 규칙(VR), 결정 사항(Q) | 업무 규칙이나 용어를 확인할 때 |
| [docs/2-prd.md](docs/2-prd.md) | PRD: 목표, 범위, 기능 요구사항(FR)과 인수 기준, 비기능 요구사항(NFR), 2일 개발 계획 | 무엇을 만들지, 완료 기준이 무엇인지 확인할 때 |
| [docs/3-user-scenario.md](docs/3-user-scenario.md) | 사용자 시나리오 SC-01~SC-18: 사용자 흐름과 예외 흐름 | 동작 흐름과 테스트 시나리오를 확인할 때 |
| [docs/4-wireframes.md](docs/4-wireframes.md) | 와이어프레임 WF-01~WF-10: 화면 구조, 데스크톱·모바일 배치, 화면 이동 | 화면을 구현할 때 |
| [docs/5-project-principle.md](docs/5-project-principle.md) | 프로젝트 구조 설계 원칙: 레이어, 네이밍, 테스트, 보안·운영, 디렉토리 구조 | 코드를 작성하거나 파일을 놓을 위치를 정할 때 |
| [docs/9-style-guide.md](docs/9-style-guide.md) | 스타일 가이드: 색상, 글꼴, 간격, 컴포넌트 모양(모든 수치는 제안) | 프론트엔드 화면의 시각 스타일을 구현할 때 |

## 문서 사용 규칙

- 문서 사이에 내용이 다르면 도메인 정의서, PRD, 사용자 시나리오, 와이어프레임, 프로젝트 구조 설계 원칙 순으로 따른다.
- (가정)과 (제안)으로 표시된 내용은 사용자가 확정한 것이 아니다. 확정된 결정은 도메인 정의서 8절의 Q-01~Q-20이다.
- 규칙을 바꿔야 하면 코드보다 문서를 먼저 고치고, 문서의 버전과 변경 이력을 함께 갱신한다. 번호를 바꾸면 다른 문서의 참조도 맞춘다.
- PRD의 P-01(성공 지표 기한)과 P-03의 남은 부분(배포 범위, 운영 DB, 운영 도메인)은 아직 결정되지 않았다. 임의로 정하지 않는다. 배포 대상은 Vercel이고 컨테이너(Docker)는 쓰지 않는다(P-03 일부 확정). P-02는 한국 시간(Asia/Seoul)으로 확정되었다.
- 접근성과 페르소나별 시나리오는 사용자가 범위에서 제외했다.

## 백엔드 테스트 스크립트

모든 명령은 `backend/`에서 실행한다. 테스트 DB(`TEST_DATABASE_URL`, 이름이 `_test`로 끝나야 함)를 쓰며 개발 DB는 건드리지 않는다. 비밀 값은 `backend/.env` 또는 저장소 루트 `.env`에서 읽는다.

| 명령 | 파일 | 내용 |
|---|---|---|
| `npm test` | `tests/rules/`, `tests/api/` | 단위(순수 규칙)와 API 통합 테스트(`node:test`, `--test-concurrency=1`). Task별 완료 조건을 검증한다. 권한 위반(SC-17)은 `tests/api/authorization.test.js`와 픽스처 `tests/helpers/sc17.js` |
| `npm run test:rules` / `npm run test:api` | 위와 같음 | 규칙 테스트만, API 통합 테스트만 |
| `npm run test:db` | `scripts/db-constraints.mjs`, `tests/db/*.constraints.sql` | DB 제약 검증(DB-04~DB-07). 테스트 DB를 DB-03 스크립트로 다시 만든 뒤 psql로 SQL 파일을 실행해 제약별 PASS/FAIL을 출력한다. 각 파일은 트랜잭션 안에서 검증하고 ROLLBACK한다 |
| `npm run test:e2e` | `scripts/e2e-scenarios.mjs` | 사용자 시나리오(SC-01~SC-18) 기반 종합 테스트. 앱을 실제 HTTP로 띄워 시나리오 순서대로 호출하고 결과를 리포트로 남긴다 |

### 시나리오 종합 테스트 (`scripts/e2e-scenarios.mjs`)

- **동작**: 테스트 DB를 초기화하고(DB-03 스크립트) 기준 시각을 2026-12-16(한국)으로 고정해 앱을 띄운 뒤, `docs/3-user-scenario.md`의 시나리오를 단계별로 호출한다. 각 단계는 `step(이름, 검증)`으로 등록하며 근거 번호(FR, Q 등)를 함께 적는다.
- **결과 구분**: 단계마다 ✅ 통과, ❌ 실패, ⏭️ 건너뜀(API로 확인할 수 없는 단계) 중 하나다. 실패가 있으면 종료 코드 1이다.
- **리포트**: 콘솔에 시나리오별 요약을 출력하고 `backend/reports/e2e-report.md`에 요약 표, 단계별 상세, 실패 항목을 저장한다. `reports/`는 `.gitignore` 대상이다.
- **범위**: SC-01~SC-17 전체(BE-01~BE-24)와 운영 점검(헬스 체크, 오류 형식, 로그 마스킹)을 검증한다. 공유 상태는 공유 요청·승인 API로 만든다(`shareVia`). 건너뛰는 단계는 SC-18(반응형 화면, 프론트엔드 범위)뿐이다. `tests/helpers/fixtures.js`의 `insertShare`는 DB 직접 입력이 필요한 일부 API 테스트에만 남아 있다.
- **단계 추가 방법**: `await step('이름', async () => { ... }, '근거')`로 추가한다. 사용자 만들기 `newUser`, 호출 `api(method, path, token, body, headers)`, 일정 등록 `addSchedule`, 목록·캘린더 `listOf`·`calendarOf`, 이동 `move`, 공유 `shareVia(요청자, 소유자, 카테고리 id 목록)`·`requestShare`·`decide`, 변경 없음 확인 `snapshot`(일정·카테고리·회차 완료·공유 관련 테이블)을 쓴다.
- **주의**: 스크립트는 실제 서버 코드(`createApp`)를 쓰므로 저장소·서비스 목(mock)을 쓰지 않는다(PR-23). 로그·응답에 비밀번호, 토큰, 일정 제목이 노출되는지도 확인한다(PR-33).
