# TCalendar 프로젝트 구조 설계 원칙 (초안)

> **버전 0.13** (최종 수정일: 2026-12-18, 승인 전). 변경 이력은 7.2절에 기록한다.
> **기준 문서**: [도메인 정의서](./1-domain-definition.md) v0.6, [PRD](./2-prd.md) v0.13, [사용자 시나리오](./3-user-scenario.md) v0.10, [와이어프레임](./4-wireframes.md) v0.9. 내용이 다르면 도메인 정의서, PRD, 시나리오, 와이어프레임, 이 문서 순으로 따른다.
> 규칙은 번호(NFR, FR, BR, ST, SH, VR, Q, SC, WF, P)로만 참조하고 내용을 옮기지 않는다. "FR-04의 3번"은 PRD 인수 기준이다.
> 확정된 기술 제약은 React 19(빌드 도구 Vite), Node.js 26 + Express, PostgreSQL 17뿐이다(NFR-02). **(제안)** 은 기준 문서에 없어 이 문서가 제안하는 내용이며 확정이 아니다. 언어는 문서로 확정된 바 없으며 구현은 JavaScript(ESM, `.js`/`.jsx`)로 되어 있다(구현 반영). 6절의 디렉토리 구조는 2026-12-18 현재 저장소의 실제 구조다.
> API 명세(엔드포인트 목록, 요청·응답 스키마)는 `backend/swagger.yaml`이, DB 스키마(테이블·컬럼 정의)는 `docs/7-erd.md`와 `backend/migrations`가 정한다. 이 문서는 네이밍 규칙과 책임 위치만 정한다.

## 1. 최상위 원칙

모든 원칙은 다음 제약에서 출발한다: 1인 개발, 2일, 하나의 Phase(PRD 2절, 5절), 반응형 웹(NFR-01), 향후 같은 API를 쓰는 별도 모바일 앱(PRD 2절 제외 항목, NFR-05), 서버 권한 검사(NFR-03).

**PR-01 문서가 기준이고, 코드는 번호로 문서를 따른다**
- 구현이 문서와 다르면 코드를 고치기 전에 문서를 고친다. 결정(Q-xx)이 바뀌면 도메인 정의서 8절, PRD 8절의 영향 FR, 코드 순서로 반영한다.
- 규칙을 구현한 코드와 테스트에는 근거 번호를 남긴다(PR-21, PR-24).
- 이유: 2일 안에서 결정 변경은 곧 재작업이다(PRD 7절). 번호 검색으로 영향 범위를 바로 찾을 수 있어야 한다.

**PR-02 규칙과 권한의 최종 판정은 서버가 한다**
- 인증, 소유자, 공유 권한과 BR, ST, SH, VR 판정은 백엔드에서 한다. 프론트엔드의 버튼 숨김, 비활성, 사전 검증은 편의 기능이며 서버 검사를 대신하지 않는다.
- 모든 변경 API는 화면을 거치지 않은 직접 요청이 온다고 보고 검사한다.
- 근거: NFR-03, NFR-05, FR-05의 3번, SC-17.

**PR-03 API는 웹 화면에 종속되지 않는다**
- 엔드포인트는 화면(WF-xx)이 아니라 도메인 리소스(도메인 정의서 2절 용어) 단위로 만든다. 화면 이름을 딴 API를 만들지 않는다.
- 응답은 JSON 데이터와 오류 코드만 담는다. HTML, 화면 문구, 색상값을 담지 않는다. 색상 구분(VR-11)에는 "자신의 일정인가"라는 데이터만 제공한다.
- 브라우저 없이 API 호출만으로 NFR-05의 확인 항목을 수행할 수 있어야 한다.
- 근거: NFR-05, PRD 2절.

**PR-04 구성 요소는 프론트엔드 1개, 백엔드 1개, DB 1개다**
- 한 저장소에 frontend, backend, docs를 둔다(6.1절). frontend와 backend는 서로의 코드를 import하지 않고 HTTP API로만 통신한다.
- 백엔드는 하나의 Express 프로세스, DB는 하나의 PostgreSQL 17 데이터베이스다. 마이크로서비스, 메시지 큐, 이벤트 소싱, 별도 캐시 서버를 도입하지 않는다. 성능·가용성 목표가 없기 때문이다(PRD 4절).
- 공통 베이스 클래스, 범용 저장소, 플러그인 구조 같은 추상화는 같은 코드가 세 곳 이상에서 반복될 때만 만든다.
- 근거: PRD 2절, 5절, 6절, NFR-02.

**PR-05 코드는 기능 영역으로 나누고, 기능 하나를 화면부터 DB까지 함께 끝낸다**
- 기능 영역은 인증, 카테고리, 일정, 공유 네 가지다(도메인 정의서 3절, PRD 3.1~3.6절). 백엔드 모듈과 프론트엔드 기능 폴더는 이 넷으로 나눈다(6.4절). 반복 일정은 일정 영역에 속하며 처음부터 일정 설계에 포함한다(PRD 5절, 7절).
- PRD 5절의 순서대로 한 기능의 서버 검증, 권한 검사, 테스트, 반응형 화면을 같이 끝내고 다음 기능으로 간다. 권한 검사와 반응형을 마지막에 몰아 하지 않는다.

**PR-06 반응형은 하나의 화면 코드로 처리한다**
- 휴대폰용과 데스크톱용 페이지나 라우트를 따로 만들지 않는다. 같은 컴포넌트에서 배치만 바뀐다(WF 5절).
- 모든 화면은 360px과 1280px에서 가로 스크롤이 없어야 한다(NFR-01). 드래그(FR-12)로 하는 변경은 일정 수정(FR-05)으로도 할 수 있어야 한다(PRD 7절, SC-18).

**PR-07 미결정 사항과 (제안)은 코드에서 확정하지 않는다**
- P-02(오늘의 기준 시간대)는 한국 시간(Asia/Seoul)으로 확정되었다. 설정 값 하나(`APP_TIMEZONE`, PR-28)로만 읽고 코드에 상수로 쓰지 않는다.
- P-03(운영 환경 배포)에 의존하는 코드나 설정을 넣지 않는다(PR-35).
- 기준 문서의 (제안) 인수 기준(예: FR-13의 3번 중 자기 요청 거부, FR-15의 5번)은 사용자가 채택한 것만 구현한다(PRD 9절). 채택 여부는 해당 기능 착수 전에 확인한다.

## 2. 의존성/레이어 원칙

### 2.1 백엔드 레이어

| 레이어 | 파일 | 책임 | 하지 않는 것 |
|---|---|---|---|
| 라우트 | `<영역>.routes.js`, `<영역>.validator.js` | URL 연결, 인증 미들웨어 적용, 입력 형식 검증, 서비스 호출, 응답 변환. validator는 같은 모듈 rules의 상수(길이 상한, 정렬 기준, 상태 목록)만 import할 수 있다 | SQL, 업무 규칙 판정 |
| 서비스 | `<영역>.service.js` | 유스케이스 하나당 함수 하나. 조회, 권한 판정, 규칙 판정, 저장을 트랜잭션으로 묶음 | `req`/`res` 접근, SQL 작성 |
| 규칙 | `<이름>.rules.js` | BR, ST, SH, VR 판정과 계산(회차, 상태, 전이, 공유 범위 선택)을 순수 함수로 | DB, Express, 설정, 현재 시각 직접 조회, 다른 모듈 import |
| 저장소 | `<영역>.repository.js` | 파라미터 바인딩 SQL, 행과 객체 변환 | 권한 판정, 다른 저장소 호출 |

```text
routes ──> service ──> rules
              │
              └──────> repository ──> db/pool
middleware(request-logger, cors, authenticate, error-handler)는 app.js가 조립하며 authenticate는 라우터 단위로 적용
middleware/authenticate는 auth 모듈의 token.service와 session.repository를 호출한다 (구현 반영, 6-arch-diagram A-02)
common(errors, clock, logger, mask), config는 rules를 제외한 모든 레이어가 사용
rules는 common, config를 포함해 아무것도 import하지 않으며 같은 모듈의 rules만 import한다 (예: schedule.rules, status.rules → recurrence.rules)
```

**PR-08 백엔드 의존은 routes, service, (rules, repository) 한 방향이다**
- 역방향 import를 하지 않는다. routes가 repository를 직접 호출하지 않는다.
- SQL은 repository 파일에만 둔다.
- 서비스는 `req` 대신 인증된 사용자 id와 검증된 입력 값을 인자로 받는다.

**PR-09 도메인 규칙은 rules 레이어의 순수 함수로 한 곳에만 구현한다**
- 같은 규칙을 두 곳 이상에 구현하지 않는다. 서비스는 rules 함수를 호출만 한다. 현재 날짜는 인자로 받는다(PR-26).
- 동시 요청에서도 지켜야 하는 유일성(BR-02 이름 중복, Q-05 대기 요청 하나, Q-06 공유 하나)은 rules 검사와 함께 DB 제약으로도 보장한다(PR-34).

### 2.2 규칙별 책임 위치

| 규칙 | 위치 | 비고 |
|---|---|---|
| BR-01 | 백엔드 `middleware/authenticate` | 프론트 인증 가드는 화면 이동용일 뿐이다 |
| BR-02, Q-08, Q-12 | `category.rules` + `category.service` | 공유 여부는 shares 저장소로 확인(PR-14) |
| BR-03 | 가입 시 생성은 `auth.service`, 미지정 시 적용은 `schedule.service` | 가입과 '기본' 생성은 한 트랜잭션(PR-13) |
| BR-04 | `schedule.rules`의 권한 판정 + `schedule.service` | 완료와 드래그도 수정 권한으로 검사 |
| BR-05, BR-06 | `schedule.rules` | validator는 일자·시간 형식만 본다 |
| BR-07, Q-03 | `schedule.rules`(이동 계산) + `schedule.service` | 프론트는 낙관적 표시와 실패 시 원복만(FR-12의 4번) |
| BR-08, BR-09, VR-10, Q-04 | `recurrence.rules` | 회차 전개는 이 파일에서만 한다 |
| BR-10, Q-10 | `share.rules`(메시지), `share.service`(이메일 정확 일치 조회) | 부분 검색 함수를 만들지 않는다 |
| BR-11, BR-13, SH-01~SH-03, Q-05~Q-07, Q-11, Q-13, 6절 상태도 | `share.rules`(허용 전이, 카테고리 수 조건) + `share.service` | 전이표 밖의 상태 변경은 거부 |
| BR-12, FR-15의 1번 | `share.repository`의 공유 범위 함수 `findVisibleCategoryIds`(PR-11) | |
| ST-01~ST-04, Q-01, Q-02 | `status.rules` | "오늘"은 `common/clock`이 주입 |
| VR-01~VR-03 | 선택 UI는 프론트, 범위 교집합은 백엔드: `schedule.rules`의 `narrowToVisible`, `selectVisibleCategoryIds`(PR-11) | 이 함수는 schedules 모듈의 순수 함수이므로 rules가 다른 모듈을 import하지 않는다(PR-14) |
| VR-04~VR-08, Q-09 | `schedule.service` + `status.rules`, `recurrence.rules` | PR-12 |
| VR-09, VR-11, VR-12, Q-14 | 프론트엔드 | PR-16 |

**PR-10 권한 검사는 두 단계이며 모두 서버에서 한다 (NFR-03)**
- 1단계 인증(BR-01, FR-01의 3번): 가입, 로그인, 헬스 체크, 토큰 갱신, 로그아웃을 뺀 모든 라우트에 인증 미들웨어를 적용한다. 갱신과 로그아웃은 만료된 액세스 토큰으로도 올 수 있어 본문의 리프레시 토큰으로 식별한다(Q-15, FR-01의 11번). 미들웨어는 라우터 단위로 걸어 개별 라우트의 누락을 막는다.
- 2단계 리소스 권한(BR-04, FR-03, FR-06의 3번, FR-12의 3번, FR-13의 6번, FR-14의 4번, FR-16의 4번, FR-17): 서비스가 대상을 조회한 직후, 변경 전에 rules의 권한 판정 함수로 검사한다. 권한 판정 없이 변경 저장소 함수를 부르는 서비스 함수를 만들지 않는다.
- 사용자 식별은 인증 정보에서만 얻는다. 요청 본문이나 쿼리의 소유자·요청자 id를 신뢰하지 않는다.

**PR-11 공유 범위는 조회 쿼리 단계에서 한정한다**
- 조회 가능 범위(자신의 카테고리와 공유 중인 공유의 승인 카테고리, BR-12, SH-01, Q-07)는 `share.repository`의 함수 하나(`findVisibleCategoryIds`)로만 정의한다. 일정 목록, 캘린더, 일정 단건, 필터용 카테고리 목록 조회가 모두 이 범위를 쓴다.
- 클라이언트가 보낸 사용자·카테고리 선택(VR-01~VR-03)은 이 범위와의 교집합으로만 적용한다. 교집합 계산은 `schedule.rules`의 `narrowToVisible`, `selectVisibleCategoryIds`가 하고, 범위 밖 id는 오류 없이 결과에서 빠진다.
- 범위 밖 데이터를 가져와 프론트엔드에서 거르지 않는다. 승인되지 않은 카테고리의 이름도 응답에 넣지 않는다(FR-15의 1번).

**PR-12 회차 전개, 상태 판정, 목록 필터·정렬은 서버가 계산한다**
- 캘린더 조회 API는 요청 범위의 회차를 펼쳐 반환하고(VR-10), 목록 조회 API는 반복 일정을 한 건으로 반환한다(VR-07).
- 상태(VR-05), 기간(VR-06), 정렬(VR-08) 조건은 서버가 적용한다. 반복 일정은 회차를 계산해야 판정되므로, SQL로 범위와 카테고리를 좁힌 뒤 서비스에서 rules로 거르고 정렬한다. 성능 목표가 없고(PRD 4절) 사용자당 일정 수가 적으므로 이 방식을 기본으로 한다.
- 프론트엔드는 회차와 상태를 다시 계산하지 않는다. 향후 모바일 앱이 같은 규칙을 다시 구현하지 않게 하기 위함이다(NFR-05).

**PR-13 한 요청의 변경은 하나의 트랜잭션으로 처리한다**
- 여러 행을 바꾸는 유스케이스(가입과 '기본' 생성 BR-03, 카테고리 삭제와 일정 이동 Q-08, 승인과 공유 생성 BR-11, 공유 카테고리 변경 Q-06, 반복 전체 변경 Q-03)는 트랜잭션 하나로 처리한다.
- 규칙이나 권한 위반이면 롤백하여 데이터가 바뀌지 않게 한다(PRD 3절의 "거부"). 트랜잭션의 시작과 끝은 서비스에서만 다룬다.

**PR-14 모듈 사이 의존은 서비스에서 다른 모듈의 저장소로만 한다**
- 서비스는 다른 모듈의 서비스를 호출하지 않는다. 필요한 데이터는 다른 모듈의 저장소를 같은 트랜잭션 안에서 호출해 얻는다(예: 카테고리 삭제 시 공유 여부 Q-12, 일정 조회 시 공유 범위 PR-11).
- routes와 rules는 다른 모듈의 파일을 import하지 않는다. 이로써 모듈 간 순환 의존이 생기지 않는다. 서비스가 다른 모듈의 저장소를 부르는 현재 의존은 auth→categories, categories→schedules·shares, schedules→categories·shares, shares→auth·categories다(6-arch-diagram 2.2절). 저장소는 다른 모듈을 import하지 않는다.
- 공유 범위 선택 함수(`narrowToVisible`, `selectVisibleCategoryIds`)는 schedules 모듈만 쓰므로 `schedules/schedule.rules.js`에 둔다.

### 2.3 프론트엔드 레이어

| 레이어 | 위치 | 책임 | 하지 않는 것 |
|---|---|---|---|
| 앱 셸 | `main.jsx`, `App.jsx`, `AppShell.jsx` | 라우팅, 로그인 여부에 따른 화면 이동, 로그인 후 공통 틀과 내비게이션 배치(WF 3.1절). `AppShell`은 features(로그인 사용자 정보)를 아는 조립 계층이라 `components/` 밖 `src/` 바로 아래에 둔다 | 업무 데이터 조회 |
| 기능 | `features/<영역>/` | 화면(WF-xx) 컴포넌트, 그 화면의 상태와 훅, api 함수 호출 | 다른 기능 폴더 import |
| 공용 컴포넌트 | `components/` | 도메인을 모르는 UI(대화상자, 하단 시트, 내비게이션 바, 화면 모드 전환 버튼) | api, features import (utils는 가능) |
| API 클라이언트 | `api/` | HTTP 호출, 인증 정보 첨부, 오류 응답을 공통 형식으로 변환 | React import |
| 유틸 | `utils/`, `hooks/` | 날짜 표시 형식, 캘린더 배치 계산, 로거, 화면 모드 같은 공용 함수 | api 호출 |

**PR-15 프론트엔드 의존은 앱 셸, features, (components, api, utils, hooks) 한 방향이다**
- 컴포넌트에서 HTTP를 직접 호출하지 않고 `api/` 함수를 쓴다.
- 기능 폴더끼리 import하지 않는다. 두 기능이 같이 쓸 것은 도메인을 모르게 만들어 `components/`로 옮기거나, 데이터는 `api/`로 각자 가져온다. 현재 화면 너비 훅은 calendar의 `useMediaQuery`와 shares의 `useIsMobile`로 두 곳에 있다. 세 곳 이상이 되면 `hooks/`로 합친다(PR-04).
- `hooks/`는 현재 비어 있고(`.gitkeep`), 훅은 각 기능 폴더 안에 있다. 인증 상태는 `features/auth/AuthContext`가 로그인 사용자 하나만 전역으로 가진다.
- 전역 상태는 로그인 사용자 정보 하나만 둔다. 서버 데이터는 화면 진입과 변경 후 다시 조회한다(제안). 상태 관리 라이브러리는 정하지 않는다.

**PR-16 프론트엔드는 표시 규칙과 입력 편의만 가진다**
- 프론트엔드에 두는 것: VR-09 뷰 전환, VR-11 색상(서버가 준 소유 구분 사용), VR-12 첫 글자, 체크박스 선택 상태, 반복·삭제 확인 대화상자(WF-09, WF-10), 목록에서 회차 완료를 제공하지 않는 것(Q-14).
- 사전 검증(FR-04의 3~4번, FR-13의 2번 글자 수 표시)은 해도 되지만, 서버가 거부하면 서버의 오류 코드로 문구를 표시한다.
- 공유된 일정의 읽기 전용 표시는 서버 응답의 소유 구분으로 판단하며, PR-10을 대신하지 않는다.

## 3. 코드/네이밍 원칙

**PR-17 도메인 용어는 아래 대응표 하나로 코드 전체에서 쓴다**

| 도메인 용어 (2절) | 코드 | 비고 |
|---|---|---|
| 사용자 | `user` / `users` | 로그인 식별자는 `email`(Q-10) |
| 카테고리, 기본 카테고리 | `category` / `categories`, `isDefault` | |
| 일정 | `schedule` / `schedules` | `event`, `todo`, `task`를 쓰지 않는다 |
| 반복 주기, 반복 종료일 | `recurrence`(`none`, `yearly`, `monthly`, `weekly`, `daily`), `recurrenceEndDate` | Q-04 |
| 회차, 회차 완료 | `occurrence`, `occurrenceCompletion` | 회차는 저장된 일정이 아니다(BR-09) |
| 일정 상태 | `status`: `not_started`, `in_progress`, `completed`, `overdue` | 5절 표 순서 |
| 소유자, 요청자 | `owner`(`ownerId`), `requester`(`requesterId`) | |
| 공유 요청, 이유 메시지 | `shareRequest`, `reason` | 상태: `pending`, `approved`, `rejected`, `withdrawn` |
| 공유, 공유 카테고리 | `share`, `sharedCategory` | 상태: `active`, `ended` |
| 공유된 일정 | 응답의 `isOwn: false` | 별도 객체를 만들지 않는다(BR-12 원본) |
| 승인, 거절, 철회, 취소(요청자), 중단(소유자) | `approve`, `reject`, `withdraw`, `cancel`, `stop` | 취소와 중단을 구분한다(BR-13) |

- 대응표에 없는 동의어를 만들지 않는다. 새 용어가 필요하면 도메인 정의서 2절에 먼저 추가하고 이 표를 고친다.
- 화면 문구는 도메인 정의서 2절, 5절의 한국어 용어를 그대로 쓴다(예: "기한 경과"를 "지연"으로 바꾸지 않는다).

**PR-18 파일과 식별자 표기를 통일한다**

| 대상 | 규칙 | 예 |
|---|---|---|
| 백엔드 모듈 디렉토리 | 기능 영역 복수형 소문자 | `modules/schedules` |
| 백엔드 모듈 파일 | `<단수 이름>.<레이어>.js`(확장자 제안) | `schedule.service.js`, `recurrence.rules.js` |
| 백엔드 기타 파일 | kebab-case | `error-handler.js` |
| 프론트 컴포넌트 파일 | 컴포넌트 이름과 같은 PascalCase | `ScheduleFormPage.jsx`(확장자 제안) |
| 프론트 기타 파일 | camelCase | `api/shares.js`, `utils/calendarLayout.js` |
| 변수, 함수 | camelCase, 함수는 동사로 시작 | `approveShareRequest`, `findVisibleCategoryIds` |
| 불리언 | `is`/`has`/`can` 접두 | `isDefault`, `canModifySchedule` |
| 컴포넌트 | PascalCase, 화면 단위는 `Page`, 탭은 `Tab`, 대화상자는 `Dialog` 접미 | `CalendarPage`, `CategoryDeleteDialog` |
| 상수 | UPPER_SNAKE_CASE | `REASON_MAX_LENGTH` |
| 테스트 파일 | 대상 이름 + `.test` | `recurrence.rules.test.js` |

- 화면 컴포넌트 파일 첫 줄 주석에 WF 번호를 적는다(예: `// WF-03`). 공통 요소는 절 번호를 적고(`NavBar`는 `// WF 3.1`, `OwnerCategoryFilter`는 `// WF 3.2`), WF 번호가 없는 컨테이너(`SharePage`, `AppShell`)는 역할을 적는다. 구현은 이 규칙을 지키고 있다(2026-12-18 확인).

**PR-19 DB 객체는 snake_case로 이름 짓는다**
- 테이블은 복수형, 컬럼은 단수형 snake_case이며 용어는 PR-17을 따른다(예: `share_requests`, `owner_id`).
- 기본 키는 `id`, 외래 키는 `<참조 역할>_id`, 일자는 `*_date`, 시간은 `*_time`, 기록 시각은 `created_at`, `updated_at`으로 한다.
- 제약과 인덱스는 `pk_<테이블>`, `fk_<테이블>_<컬럼>`, `uq_<테이블>_<컬럼들>`, `ck_<테이블>_<조건>`, `ix_<테이블>_<컬럼들>`로 이름 짓는다.
- 열거 값은 PR-17의 영문 소문자 값을 그대로 저장한다. 테이블과 컬럼 정의는 별도 DB 설계 문서에서 정한다.

**PR-20 API 경로와 데이터 형식을 통일한다**
- 경로는 `/api/v1`로 시작한다. 향후 모바일 앱과의 호환이 깨지는 변경은 버전을 올린다(NFR-05).
- 리소스는 복수형 kebab-case 명사로 쓴다(예: `/api/v1/schedules`, `/api/v1/share-requests`).
- 생성, 조회, 수정, 삭제는 HTTP 메서드로 표현한다. 6절 상태도의 전이는 `POST /<리소스>/{id}/<동사>`로 표현하고, 동사는 PR-17의 `approve`, `reject`, `withdraw`, `cancel`, `stop`만 쓴다.
- JSON 필드는 camelCase다. 일자는 `YYYY-MM-DD`, 시간은 `HH:mm` 문자열로 따로 주고받고, 종일 일정의 시간은 `null`이다(BR-05). 상태 판정이 일자 기준(ST-02)이고 기준 시간대가 한국 시간(P-02)으로 정해져 있으므로 일자와 시간은 따로 주고받으며 일시를 시간대가 붙은 값으로 합치지 않는다. "오늘"은 서버가 기준 시간대로 계산하고 클라이언트의 시간대를 쓰지 않는다.

**PR-21 오류 코드와 규칙 주석에 번호를 남긴다**
- 오류 코드는 `<영역>_<사유>` 형식의 UPPER_SNAKE_CASE 영문이다(예: `SCHEDULE_END_BEFORE_START`, `SHARE_REQUEST_ALREADY_PENDING`). 프론트엔드는 코드로 문구를 고른다.
- rules 함수와 오류 코드 정의 옆에 근거 번호만 주석으로 단다(예: `// BR-06`, `// Q-12`). 규칙 내용을 주석에 옮기지 않는다.

**PR-22 커밋 메시지는 영역과 근거 번호를 담는다**
- 형식: `<type>(<scope>): <한국어 요약> (<근거 번호>)`. type은 `feat`, `fix`, `test`, `refactor`, `docs`, `chore`, scope는 `auth`, `categories`, `schedules`, `shares`, `db`, `infra` 중 하나다. 문서만 바꾸면 scope를 생략할 수 있다.
- 예: `feat(shares): 대기 중인 공유 요청 철회 (FR-13의 6번, Q-13)`
- 한 커밋은 한 기능 영역의 한 가지 변경만 담는다. 비밀 값 파일을 커밋하지 않는다(PR-29).

## 4. 테스트/품질 원칙

**PR-23 테스트는 정해진 층으로만 나눈다**

| 층 | 대상 | 방식 | 위치와 명령(`backend/`, `frontend/`에서 실행) |
|---|---|---|---|
| 규칙 단위 테스트 | rules의 모든 함수: 회차(BR-08, Q-04의 말일, 반복 종료일), 상태(ST-01~ST-04, Q-01, Q-02), 일자 검증(BR-05, BR-06), 공유 전이(6절, Q-05, Q-06, Q-13), 카테고리(BR-02, Q-08, Q-12), 시계 | DB 없이 함수 호출(`node:test`) | `backend/tests/rules/`, `npm run test:rules` |
| API 통합 테스트 | 서버가 판정하는 FR 인수 기준 전부, SC-17 | 실제 PostgreSQL 17 테스트 DB에 HTTP 요청(`node:test`, `--test-concurrency=1`) | `backend/tests/api/`, `npm run test:api` |
| 백엔드 전체 | 위 두 층 | | `npm test` (`tests/rules`, `tests/api`) |
| DB 제약 검증 | 마이그레이션의 유일성·CHECK·FK·트리거(DB-04~DB-07), 95건 | 테스트 DB를 새로 만들고 SQL 파일을 `psql`로 실행해 PASS/FAIL 집계, 각 파일은 롤백 | `backend/tests/db/*.constraints.sql`, `backend/scripts/db-constraints.mjs`, `npm run test:db` |
| 시나리오 종합 테스트 | 사용자 시나리오 SC-01~SC-17과 운영 점검(OPS). SC-18(반응형)은 API 대상이 아니라 건너뛴다 | 앱을 실제 HTTP로 띄워 시나리오 순서대로 호출. 통과, 실패, 미구현(건너뜀)로 구분하고 `backend/reports/e2e-report.md`에 저장(`.gitignore` 대상) | `backend/scripts/e2e-scenarios.mjs`, `npm run test:e2e` |
| 프론트엔드 단위 테스트 | 순수 로직: 날짜, 캘린더 배치, 필터, 일정 폼 변환, api 클라이언트(401 갱신), 로거, 화면 모드, 공유 오류 문구 | vitest(`vite.config.js` 사용, 별도 설정 파일 없음). 컴포넌트 렌더링 테스트는 없다 | `frontend/tests/*.test.js`, `npm test`(`vitest run`), `npm run test:coverage` |
| 수동 확인 | 화면 표시와 드래그(FR-09~FR-12), 반응형(NFR-01, SC-18) | SC별 체크리스트로 360px, 1280px에서 확인 | `docs/test-checklist.md` |

- 백엔드에서는 저장소와 서비스를 목(mock)으로 격리한 단위 테스트를 만들지 않는다. API 통합 테스트와 시나리오 종합 테스트가 같은 경로를 실제 DB로 확인한다. 공용 헬퍼는 `tests/helpers/`(`test-app.js` 앱 기동·테스트 DB 초기화, `api.js` 호출, `fixtures.js` 사용자·일정 픽스처, `sc17.js` SC-17 픽스처)에 있다.
- 모든 백엔드 테스트는 `TEST_DATABASE_URL`(이름이 `_test`로 끝나고 개발 DB와 달라야 함)만 쓰고 개발 DB를 건드리지 않는다(PR-34).
- 프론트엔드 자동 테스트와 `test:e2e`, `test:db`는 PRD 9절의 완료 조건이 아니라 회귀 방지용이다. 프론트엔드 테스트 프레임워크 vitest는 구현에서 채택되었으며 사용자가 확정한 것은 아니다(제안).

**PR-24 테스트 이름으로 인수 기준과 시나리오에 연결한다**
- 통합 테스트 이름은 `FR-xx-n` 또는 `SC-xx-n`으로 시작한다(예: `FR-04-3 시간을 하나만 입력하면 거부한다`, `SC-17-5 공유받은 일정을 드래그하면 거부한다`). 규칙 단위 테스트는 규칙 번호로 시작한다(예: `Q-04 31일 매월 반복은 30일까지인 달에 30일`).
- FR-01~FR-19의 모든 인수 기준은 자동 테스트나 수동 체크리스트 항목 중 하나 이상에 대응해야 한다(PRD 9절). 대응표는 수동 체크리스트 파일(제안: `docs/test-checklist.md`)에 둔다.
- 테스트 데이터의 날짜는 문서 예시(오늘 12월 16일, FR-06의 1번, SC-11)를 그대로 쓴다.
- "거부" 검증은 오류 응답과 DB가 요청 전과 같음을 둘 다 확인한다(PRD 3절).

**PR-25 권한 위반은 SC-17 표의 행마다 자동 테스트로 확인한다**
- SC-17 사전 조건(사용자 A, B, C, B에서 A로 '업무'만 공유)을 공용 픽스처로 만들고, 표의 1~11번을 각각 별도 API 테스트로 둔다. 화면을 거치지 않는다(NFR-03).
- 각 테스트는 오류 응답, 데이터 불변, 응답 본문에 범위 밖 데이터(일정 제목, 카테고리 이름)가 없음을 확인한다.
- 같은 원칙(PR-10)이 적용되지만 SC-17에 없는 요청도 같은 파일에 추가한다(제안): 다른 사용자의 카테고리 수정·삭제(FR-03), 소유자가 아닌 사용자의 공유 카테고리 변경(FR-17), 요청자가 아닌 사용자의 요청 철회(FR-13의 6번).
- 변경 API를 새로 만들면 비로그인 요청과 다른 사용자 요청 테스트를 함께 추가한다.

**PR-26 시간에 의존하는 코드는 시계를 주입해 테스트한다**
- "오늘"이 필요한 판정(ST-01~ST-04, Q-01, Q-02, VR-05)은 `common/clock`에서만 현재 날짜를 얻고, rules에는 날짜를 인자로 넘긴다. 테스트는 날짜를 2026-12-16으로 고정한다.
- 테스트는 기준 시간대를 `Asia/Seoul`로 명시한다. 실행하는 날이나 기계의 시간대에 따라 결과가 달라지는 테스트는 결함이다. 날짜가 바뀌는 경계(한국 시간 23:59와 00:00)를 확인하는 테스트를 포함한다(FR-06의 4번).

**PR-27 2일 범위에서 테스트 우선순위를 지킨다**
- 작성 순서: SC-17과 PR-25 추가 항목, 규칙 단위 테스트(반복, 상태), 나머지 FR 통합 테스트, 수동 체크리스트.
- 각 기능의 테스트는 PRD 5절에서 그 기능을 만드는 반일 안에 작성한다.
- 커버리지 수치는 완료 조건이 아니다. 완료 조건은 PRD 9절(인수 기준과 NFR 통과)이다. rules 레이어는 모든 분기를 테스트한다.
- 시간이 부족해도 테스트나 기능을 임의로 빼지 않고 사용자와 기간이나 범위를 협의한다(PRD 5절, 7절).

## 5. 설정/보안/운영 원칙

**PR-28 환경 설정은 한 모듈에서 읽고 시작할 때 검증한다**
- 설정은 환경 변수로 주입하고 백엔드 `src/config`에서만 읽는다. 다른 파일에서 환경 변수를 직접 읽지 않는다.
- 서버는 시작할 때 값을 검증한다. 기본값이 없는 필수 값(DB 접속 정보, 인증 비밀 값)이 없으면 시작하지 않고, 기본값이 있는 값(시간대, 토큰 수명, 포트, 허용 출처)은 없으면 기본값을 쓰되 값이 있는데 형식이 잘못되었으면 시작하지 않는다.
- 토큰 수명은 환경 변수 두 개(PR-36)로 받는다. 값이 없으면 기본값(액세스 15분, 리프레시 14일)을 쓰고, 값이 있는데 형식이 잘못되었거나 0 이하이면 시작하지 않는다.
- 환경은 development, test, production으로 나누고 test는 별도 데이터베이스를 쓴다. production 값은 P-03 결정 후 정한다.
- 프론트엔드에는 공개되어도 되는 값(API 기본 주소)만 넣는다. Vite는 `VITE_` 접두어가 붙은 변수만 브라우저 코드에 노출하므로 공개해도 되는 값에만 이 접두어를 쓰고, 비밀 값에는 쓰지 않는다.
- 호스트 분리 배포에 쓰는 설정(허용 출처)는 PR-37을 따른다.

환경 변수의 기본값은 다음과 같다. 토큰 수명, 기준 시간대, 개발용 포트(백엔드 3000, 프론트엔드 5173)는 사용자가 확정한 값이고, 변수 이름은 `VITE_API_BASE_URL`(사용자 확정)을 제외하면 (제안)이다. 운영 도메인은 정해지지 않았으므로(P-03) 도메인에 따라 달라지는 운영 값에는 기본값을 두지 않고 배포할 때 지정한다. 기본값은 `.env.example`에 적는다.

| 변수 | 기본값 | 비고 |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test`, `production` 중 하나. 다르면 시작하지 않는다. test는 `TEST_DATABASE_URL`을 쓴다(구현 반영) |
| `DATABASE_URL`, `TEST_DATABASE_URL` | 없음(필수) | 비밀 값. 환경이 test이면 `TEST_DATABASE_URL`만 필수다 |
| `JWT_SECRET` | 없음(필수) | 비밀 값(변수 이름은 제안). `NODE_ENV=production`이면 32자 이상이어야 하고 짧으면 시작하지 않는다(PR-38) |
| `EXTERNAL_HEALTH_CHECKS` | 빈 목록 | 헬스 체크에 포함할 외부 API. 쉼표로 구분한 `이름=URL`(http, https)이며 형식이 잘못되었거나 이름이 `database`이면 시작하지 않는다(PR-35) |
| `JWT_ACCESS_TTL` | `15m` | 사용자 확정(NFR-06) |
| `JWT_REFRESH_TTL` | `14d` | 사용자 확정(NFR-06) |
| `PORT` (백엔드 서버 포트) | `3000` | 사용자 확정. 포트가 이미 사용 중이면 시작하지 않는다 |
| 프론트엔드 개발 서버 포트 | `5173` | 사용자 확정. Vite 설정의 `server.port`와 `strictPort`로 고정하고, 사용 중이어도 다른 포트로 바꾸지 않고 시작하지 않는다(허용 출처와 어긋나는 것을 막기 위함) |
| `APP_TIMEZONE` | `Asia/Seoul` | 사용자 확정(P-02). 상태 판정의 "오늘" 기준. 허용되지 않는 시간대 이름이면 시작하지 않는다 |
| `CORS_ALLOWED_ORIGINS` | development는 `http://localhost:5173`(프론트엔드 개발 서버 포트), test와 production은 빈 목록 | 빈 목록이면 교차 출처 요청을 모두 거부한다. 서버는 시작하되 경고 로그를 남긴다. 목록에 `*`가 있으면 시작하지 않는다 |
| `VITE_API_BASE_URL` (프론트엔드 API 기본 주소) | development는 `http://localhost:3000/api/v1`(http, 백엔드 `PORT`). `frontend/.env.example`에 적는다 | production은 기본값 없이 배포 빌드 때 `https://` 주소로 지정한다. 없거나 `https://`가 아니면 `vite.config.js`가 빌드를 실패시킨다 |

- 백엔드는 `backend/.env`와 저장소 루트 `.env`에서 값을 읽는다(없으면 건너뜀). 변수 목록은 `backend/.env.example`(`NODE_ENV`, `DATABASE_URL`, `TEST_DATABASE_URL`, `PORT`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`, `APP_TIMEZONE`, `CORS_ALLOWED_ORIGINS`, `JWT_SECRET`, `EXTERNAL_HEALTH_CHECKS`)과 `frontend/.env.example`(`VITE_API_BASE_URL`)이 기준이며 이 표와 어긋나면 `.env.example`과 표를 함께 고친다.
- 개발 환경의 두 포트는 서로 연결되어 있다. 백엔드 `PORT`를 바꾸면 프론트엔드의 API 기본 주소를, 프론트엔드 개발 서버 포트를 바꾸면 `CORS_ALLOWED_ORIGINS`를 함께 바꾼다. 두 값을 `.env.example`에 나란히 적는다.
- JWT 서명 키, DB 접속 비밀번호 같은 비밀 값(PR-29)에는 기본값을 두지 않는다. 없으면 서버가 시작되지 않는다.

**PR-29 비밀 값은 저장소와 번들 밖에 둔다**
- DB 비밀번호, 인증 서명 키 같은 비밀 값을 코드, 커밋, 프론트엔드 번들, 로그에 넣지 않는다.
- `.env`는 `.gitignore`에 넣고, 키 이름만 적은 `.env.example`을 커밋한다. 개발용과 운영용 비밀 값을 같게 쓰지 않는다.

**PR-30 인증 정보를 보호한다 (NFR-04)**
- 비밀번호는 느린 단방향 해시로만 저장한다(제안: bcrypt 또는 argon2). 원문과 해시를 응답과 로그에 넣지 않는다. 사용자 응답은 허용 필드 목록으로 만들고 DB 행을 그대로 반환하지 않는다.
- 로그인 실패 응답은 식별자 없음과 비밀번호 불일치를 구분하지 않는다(FR-01의 2번).
- 인증 방식과 토큰 수명은 PR-36을 따른다. FR-01의 5번(로그아웃 후 거부)은 채택되었다.
- 운영 환경의 HTTPS(NFR-04, 제안)는 배포(P-03)와 함께 결정한다. 토큰이 네트워크로 오가므로 서로 다른 사이트의 호스트를 쓰는 운영 환경의 API에는 사실상 필요하다(PR-37).
- 사용자 조회는 이메일 정확 일치만 제공하고 사용자 목록이나 부분 검색 API를 만들지 않는다(Q-10).

**PR-31 모든 외부 입력을 경계에서 검증하고 SQL은 바인딩으로만 만든다**
- 본문, 쿼리, 경로 파라미터는 routes의 validator에서 형식(타입, 필수 여부, 길이, 일자·시간 형식, 열거 값)을 검증한 뒤 서비스로 넘긴다. 규칙 판정은 rules가 한다(PR-09). 검증 라이브러리는 정하지 않는다(제안).
- validator가 정의하지 않은 필드는 서비스로 넘기지 않는다. 소유자 id처럼 서버가 정하는 값을 클라이언트가 넣을 수 없어야 한다.
- SQL은 파라미터 바인딩으로만 만들고 입력을 문자열로 이어 붙이지 않는다. 정렬 기준(VR-08)처럼 SQL 구조에 들어가는 값은 허용 목록에서 고른다.
- 길이 상한은 BR-10의 200자 외에 제목과 카테고리 이름에도 둔다. 문서에 값이 없으므로 상한 값은 제안이다.
- JSON 본문은 100kb를 넘지 않아야 하며, 일자는 1900-01-01~2100-12-31 범위만 받는다(도메인 정의서 BR-05, 제안). 경로 파라미터는 프론트엔드가 인코딩해서 보낸다(`api/` 함수).

**PR-32 오류는 한 곳에서 한 형식으로 응답한다**
- 오류 응답은 `{ "error": { "code", "message" } }` 한 형식이다(필드 이름은 제안). 서비스는 공통 오류 클래스를 던지고, Express 오류 처리 미들웨어 한 곳에서만 응답으로 바꾼다.
- HTTP 상태: 400 형식·규칙 위반, 401 미인증, 403 조회 범위 안 리소스의 변경 권한 없음(예: 공유받은 일정 수정, FR-05의 3번) 또는 허용되지 않은 출처(PR-37), 404 없음 또는 조회 범위 밖(존재를 드러내지 않음, FR-05의 4번), 409 상태 충돌(BR-02 이름 중복, Q-05 대기 요청, FR-14의 4번 이미 처리됨), 500 내부 오류.
- 500 응답에 스택, SQL, 내부 메시지를 넣지 않는다. 본문 JSON 파싱 실패, 본문 크기 초과, body-parser가 던지는 그 밖의 4xx는 500이 아니라 400 `REQUEST_VALIDATION_FAILED`로 응답한다. 없는 경로는 404 `COMMON_ROUTE_NOT_FOUND`다.
- 프론트엔드는 `api/client`에서 오류를 한 형식으로 바꾸고 화면의 오류 영역에 표시한다. 드래그 저장 실패는 원래 위치로 되돌린다(FR-12의 4번).

**PR-33 로그는 구조화하고 개인정보를 남기지 않는다**
- 백엔드는 `common/logger`로만 표준 출력에 구조화 로그(제안: JSON 한 줄)를 남긴다. 수집 위치와 도구는 P-03 결정 후 정한다.
- 요청마다 요청 id, 메서드, 경로, 상태 코드, 처리 시간, 인증 사용자 id를 남긴다. 401, 403, 404 거부는 warn 수준으로 남겨 권한 위반(SC-17) 추적에 쓴다.
- 비밀번호, 인증 토큰·쿠키, 요청 본문 전체, 공유 요청 이유 메시지, 일정 제목을 로그에 남기지 않는다. 경로의 쿼리 문자열도 남기지 않으며, 이메일이 필요하면 `common/mask`의 `maskEmail`로 가려서 남긴다(프론트엔드는 `utils/logger`의 `maskEmail`). 요청 id는 응답 헤더 `X-Request-Id`로도 돌려준다.

**PR-34 스키마 변경은 마이그레이션 파일로만 한다**
- 스키마 변경은 `backend/migrations`의 SQL 파일로만 하고 DB에 직접 DDL을 실행하지 않는다.
- 파일 이름은 `YYYYMMDDHHMM_<설명>.sql`이고 이름 순으로 적용한다. 적용된 파일은 고치지 않고 새 파일을 추가한다.
- 유일성 제약(PR-09), 외래 키, 열거 값 CHECK 제약은 마이그레이션에 포함한다.
- 테스트 DB는 테스트 시작 시 `scripts/reset-test-db.sh`가 스키마를 비우고 모든 마이그레이션을 다시 적용한다. 이 스크립트는 DB 이름이 `_test`로 끝나지 않으면 아무것도 지우지 않고 종료한다. 개발용 샘플 데이터는 마이그레이션과 분리한다.
- 마이그레이션 도구는 `scripts/migrate.sh`(`psql`로 `migrations/*.sql`을 이름순 적용, 적용 이력은 `schema_migrations(filename, applied_at)` 테이블에 기록, `psql`이 PATH에 있어야 함)다. 현재 마이그레이션은 `202612160900_init.sql` 하나이며 `docs/7-schema.sql`과 같은 스키마다. `schema_migrations`는 도구용 메타 테이블이라 7-erd.md에 그리지 않는다.

**PR-35 운영 기능은 최소로 두고 배포 방식에 중립을 지킨다**
- 인증 없이 프로세스, DB, 환경 변수 `EXTERNAL_HEALTH_CHECKS`로 지정한 외부 API의 상태를 항목별로 반환하는 헬스 체크 하나를 둔다(경로: `GET /api/health`, `/api/v1` 밖). 모두 정상이면 200, 하나라도 `down`이면 503이다. 항목마다 3초 제한이 있고 병렬로 확인한다.
- DB 항목은 API 서버와 DB 서버 사이의 통신 지연을 확인할 수 있도록 연결 확보 시간(`acquireMs`)과 `SELECT 1` 왕복 시간(`queryMs`), 풀 상태를 담는다. 외부 API는 5xx가 아니면 정상으로 본다.
- 인증 없는 응답이므로 오류 내용과 외부 API 주소를 응답에 싣지 않고 로그에만 남긴다(PR-33). 단 DB 항목의 풀 상태(`pool.total`, `idle`, `waiting`)는 현재 인증 없이 공개된다(PR-38의 잔여 위험 R-05).
- API 문서는 `backend/swagger.yaml`이고, Swagger UI(`/api-docs`)는 `NODE_ENV=development`일 때만 마운트한다. 다른 환경에서는 경로 자체가 404다(`src/docs/swagger-ui.js`).
- DB 커넥션 풀은 `db/pool` 하나만 만들어 공유한다.
- 배포 대상은 Vercel, 컨테이너(Docker)는 쓰지 않는다(P-03 일부 확정). 배포 범위, 운영 DB, 운영 도메인은 아직 정하지 않았다. 개발과 테스트는 로컬에 설치한 PostgreSQL 17을 직접 쓴다. 배포 대상 전용 코드나 설정은 배포 범위가 정해질 때까지 저장소에 넣지 않으며, 같은 코드가 설정(PR-28)만 바꿔 실행되어야 한다.
- 성능 목표가 없으므로(PRD 4절) 메트릭 수집은 만들지 않는다.

**PR-36 인증은 JWT 액세스 토큰과 회전형 리프레시 토큰으로 한다 (NFR-06)**
- 액세스 토큰은 JWT이며 서명은 HS256 단일 비밀 키(환경 변수, PR-29)로 한다. 수명은 환경 변수로 설정하며 기본값은 15분이다. 전송은 `Authorization: Bearer`. 검증할 알고리즘은 서버에서 고정하고 토큰 헤더의 값을 믿지 않는다. 클레임은 `sub`(사용자 id), `sid`(세션 id), `iat`, `exp`만 담고 이메일 같은 개인정보는 담지 않는다.
- `middleware/authenticate`는 서명과 만료를 확인한 뒤 `sid` 세션이 유효한지 DB에서 확인한다. 로그아웃한 세션의 액세스 토큰은 만료 전이어도 즉시 거부한다(FR-01의 5번). 세션 확인은 권한 검사의 1단계(PR-10)이므로 이 미들웨어 한 곳에서만 한다.
- 리프레시 토큰은 불투명한 무작위 값이고 수명은 환경 변수로 설정하며 기본값은 14일이다. DB에는 해시만 저장하고 원문은 저장하지 않는다. 갱신할 때마다 새 토큰으로 교체하며, 이미 교체된 토큰이 다시 오면 그 세션을 폐기한다(FR-01의 9번). 세션 저장은 마이그레이션으로 만든 테이블에 한다(PR-34).
- 웹과 모바일 앱은 쿠키 없이 같은 방식으로 인증한다. 로그인과 갱신 응답의 본문으로 두 토큰을 받고, 요청은 `Authorization` 헤더로 보낸다. 액세스 토큰은 메모리에만 두고, 리프레시 토큰은 웹은 브라우저 저장소(localStorage), 모바일 앱은 보안 저장소(Keychain, Keystore)에 보관해 새로고침과 재시작 뒤에도 로그인을 유지한다(FR-01의 10번). 프론트엔드와 백엔드가 서로 다른 사이트이므로 쿠키 방식은 서드파티 쿠키 차단으로 갱신이 실패할 수 있어 쓰지 않는다(PR-37).
- 갱신과 로그아웃 API는 리프레시 토큰을 요청 본문으로 받는다. 웹과 모바일 앱의 API가 같다(NFR-05, PR-03).
- 리프레시 토큰이 스크립트로 읽히므로 XSS 방어를 원칙으로 한다. 사용자 입력(일정 제목, 카테고리 이름, 요청 이유 등)은 항상 이스케이프된 텍스트로만 표시하고 원시 HTML 삽입(`dangerouslySetInnerHTML` 등)을 쓰지 않으며, 제3자 스크립트를 넣지 않는다. 프론트엔드 호스트의 콘텐츠 보안 정책(CSP) 설정을 권장한다(제안, P-03). 탈취 피해는 짧은 액세스 토큰, 리프레시 토큰의 회전과 재사용 탐지(FR-01의 9번), 세션 폐기로 제한한다.
- 로그아웃은 요청한 세션만 폐기하고 다른 기기의 세션은 유지한다(FR-01의 8번).
- 프론트엔드 `api/client`는 401을 받으면 갱신을 한 번만 시도하고 원래 요청을 다시 보낸다. 동시에 실패한 요청은 갱신을 한 번으로 합친다. 갱신이 실패하면 WF-01로 이동한다(FR-01의 7번). 서버에 닿지 못한 실패(네트워크 오류)는 세션을 지우지 않는다.
- 같은 브라우저의 여러 탭이 같은 리프레시 토큰으로 동시에 갱신하면 늦은 쪽이 재사용으로 판정되어 세션이 폐기된다. 그래서 갱신은 Web Locks(`navigator.locks`, 잠금 이름 `tcalendar.refresh`)로 탭 사이에서 한 번에 하나씩 하고, 잠금을 얻은 뒤 저장소의 최신 리프레시 토큰을 읽는다. Web Locks가 없는 환경에서는 잠금 없이 갱신한다.
- 로그인, 가입, 갱신, 로그아웃 응답(`/api/v1/auth/*`)에는 `Cache-Control: no-store`를 붙여 토큰이 담긴 응답이 저장되지 않게 한다.
- 토큰과 서명 키를 로그에 남기지 않는다(PR-33). 수명은 설정으로 바꾼다(PR-28). 수명 환경 변수는 `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`로 하고(이름과 값 형식은 제안, 예: `15m`, `14d`), `.env.example`에 기본값과 함께 적는다. 코드에 수명 숫자를 직접 쓰지 않으며, 테스트(PR-23)는 짧은 값으로 바꿔 만료와 갱신을 확인한다. SC-17의 비로그인 요청 테스트(PR-25)에 만료, 위조, 폐기된 토큰과 교체된 리프레시 토큰 재사용을 포함한다.
- 근거: NFR-06, NFR-05, FR-01의 5~11번, SC-17.

**PR-37 프론트엔드와 백엔드는 서로 무관한 도메인(다른 사이트)의 호스트에 배포한다 (NFR-07)**
- 두 호스트는 서로 다른 사이트이다. 그래서 인증 쿠키를 쓰지 않는다(PR-36). 서드파티 쿠키 차단의 영향을 받지 않고, 인증 수단이 `Authorization` 헤더뿐이므로 CSRF 대상도 아니다.
- 운영 도메인은 아직 정해지지 않았다(P-03). 도메인과 출처는 배포할 때 환경 변수로만 지정하고 코드, 문서, `.env.example`에 넣지 않는다. 이 문서 예시의 `example.com`은 자리 표시일 뿐이다.
- 백엔드는 프론트엔드의 정적 파일을 제공하지 않는다. 프론트엔드는 어느 호스트에서든 API 기본 주소(`VITE_API_BASE_URL`, PR-28)만 바꿔 같은 산출물로 동작해야 하고, 주소를 코드에 쓰지 않는다. 프론트엔드 호스트가 새로고침 경로를 `index.html`로 처리하는 것은 호스트 설정이며(P-03) 저장소 코드에 넣지 않는다.
- 허용 출처는 환경 변수 `CORS_ALLOWED_ORIGINS`(쉼표로 구분한 목록, 이름은 제안)로 받는다. 와일드카드(`*`)를 쓰지 않고, 목록에 없는 출처의 요청에는 CORS 허용 헤더를 주지 않는다. 쿠키와 자격 증명은 허용하지 않는다. 허용 메서드와 헤더는 API가 쓰는 것(`Authorization`, `Content-Type`)으로 한정하고 사전 요청(preflight)에 응답한다.
- 허용 출처 목록 하나가 출처 판단의 유일한 기준이다. `Origin` 헤더가 있는데 목록에 없으면 서버가 요청을 거부한다(403). `Origin`이 없는 요청(모바일 앱 등)은 CORS 대상이 아니며 토큰으로만 판단한다. CORS는 브라우저의 보호 장치이므로 인증과 권한 검사를 대신하지 않는다(PR-02).
- 개발 환경에서는 프론트엔드와 백엔드가 서로 다른 포트이므로 같은 CORS 설정에 개발 서버 주소를 허용 출처로 둔다(PR-28의 기본값). 토큰이 헤더와 본문으로 오가므로 운영 API는 HTTPS여야 한다. 이는 NFR-04(제안)와 P-03으로 정한다.
- 프론트엔드 `api/client`는 모든 요청에 `Authorization` 헤더만 붙이고, 쿠키 포함(자격 증명) 옵션을 쓰지 않는다.
- 테스트(PR-23, PR-25)에는 허용 목록 안의 출처와 밖의 출처 요청, 목록에 없는 출처에서 온 갱신 요청의 거부(SC-17의 11번)를 포함한다.
- 근거: NFR-07, NFR-06, NFR-05, NFR-04, SC-17.

**PR-38 보안 점검 조치와 잔여 위험을 기록한다 (NFR-03, NFR-04, NFR-06)**
- 2026-12-17 전체 코드 정적 점검(상세는 `docs/8-plan.md`의 "보안 점검 조치" 문단)에서 인가 우회(IDOR), SQL 인젝션, XSS는 발견되지 않았다. 아래 조치는 구현되어 있으며 각각 테스트가 있다.

| 조치 | 위치 | 관련 원칙 |
|---|---|---|
| 모든 응답에 `X-Content-Type-Options: nosniff`, `x-powered-by` 제거 | `app.js` | PR-32 |
| 인증 응답(`/api/v1/auth/*`) `Cache-Control: no-store` | `auth.routes.js` | PR-36 |
| 일정 변경·삭제·완료·이동과 카테고리 변경·삭제 SQL에 `owner_id` 조건(서비스 판정과 겹치는 이중 방어) | `schedule.repository`, `category.repository` | PR-10 |
| 일자 범위 1900-01-01~2100-12-31 제한, 반복 회차 계산 폭주 방지(`hasOverdueOccurrence`가 회차를 펼치지 않음) | `schedule.validator`, `recurrence.rules`, `status.rules` | PR-12, PR-31 |
| JSON 본문 100kb 상한, 본문 오류는 400 | `app.js`, `error-handler` | PR-31, PR-32 |
| 운영 `JWT_SECRET` 32자 이상 | `config` | PR-28, PR-29 |
| 탭 사이 토큰 갱신 직렬화(Web Locks) | `api/client.js` | PR-36 |
| 경로 파라미터 인코딩 | `api/` | PR-31 |
| 로그 마스킹, 쿼리 문자열 미기록 | `common/mask`, `request-logger` | PR-33 |

- **잔여 위험과 후속 과제**: 아래 항목은 조치하지 않았다. 번호 R-xx는 이 문서의 것이며 8-plan.md의 점검 번호(#)를 함께 적는다. 배포 방식(P-03)이나 스키마 변경이 필요한 항목은 문서를 먼저 고친 뒤 구현한다(PR-01). 결정은 사용자가 한다.

| 번호 | 점검 | 내용 | 현재 상태와 영향 | 후속 결정 |
|---|---|---|---|---|
| R-01 | #2 | 속도 제한(로그인·가입·갱신 무차별 대입, 인증 없는 헬스 체크) | 없음. 비밀번호 대입과 계정 열거 시도를 서버가 늦추지 않는다 | 배포 방식(P-03)과 함께 결정(앱 안 제한 또는 호스트·프록시 제한) |
| R-02 | #4 | 콘텐츠 보안 정책(CSP) | 없음. 리프레시 토큰이 `localStorage`에 있어(PR-36) XSS가 나면 탈취될 수 있다. 현재 완화책은 이스케이프된 텍스트만 표시, 원시 HTML 미사용, 제3자 스크립트 없음, 토큰 회전·재사용 탐지다 | 프론트엔드 호스트의 응답 헤더로 배포 때 설정(P-03). 저장소 코드에는 넣지 않는다(PR-37) |
| R-03 | #6 | 세션 절대 수명 | 없음. 리프레시 토큰을 갱신할 때마다 만료가 14일 뒤로 밀려 사용하는 한 세션이 계속된다 | `sessions`에 절대 만료 컬럼이 필요해 7-erd.md와 마이그레이션을 먼저 바꿔야 한다 |
| R-04 | #8 | `NODE_ENV` 기본값이 `development` | 운영에서 `NODE_ENV`를 빠뜨리면 Swagger UI(`/api-docs`)가 켜지고 허용 출처 기본값이 개발용이 되며 JWT_SECRET 길이 검사가 빠진다 | 운영 배포 체크리스트에 `NODE_ENV=production` 확인을 넣는다(P-03) |
| R-05 | #9 | 헬스 체크의 `pool` 정보(`total`, `idle`, `waiting`) 공개 | 인증 없이 공개된다. 요청된 기능이라 유지 중이며 PR-35의 "내부 정보를 싣지 않는다"와 일부 어긋난다 | 공개 여부 결정 필요(비공개, 인증 필요, 또는 현행 유지) |
| R-06 | #3, #13 | 위험 수용으로 기록한 항목 | 내용은 8-plan.md의 보안 점검 기록을 따른다. 이 문서는 그 판단을 바꾸지 않는다 | 8-plan.md 참조 |

## 6. 디렉토리 구조

### 6.1 저장소 최상위

```text
mcalendar/
├── docs/          # 설계 문서 1~9(7은 erd와 schema.sql, 8은 개발 계획), test-checklist.md
├── frontend/      # React 19 웹 앱
├── backend/       # Node.js 26 + Express API 서버, DB 마이그레이션, API 명세(swagger.yaml)
├── prompt/        # 문서 생성에 쓴 프롬프트 자료 (애플리케이션 코드 아님)
├── .claude/       # Claude Code 에이전트 설정 (애플리케이션 코드 아님)
├── CLAUDE.md      # 프로젝트 지침과 문서 목록
├── .gitignore     # .env, 의존 패키지, 빌드 결과, 로그, reports/
└── .env           # 선택. 백엔드가 읽을 수 있는 저장소 루트 비밀 값 파일(커밋하지 않음, PR-29)
```

`README.md`(실행 방법)는 아직 없다. 개발 명령은 `CLAUDE.md`에 있다.

frontend와 backend는 각자 패키지 설정을 가지며 서로 import하지 않는다(PR-04). 저장소 단위 작업 공간 도구는 쓰지 않는다(제안).

### 6.2 백엔드 (2026-12-18 실제 구조, ESM `.js`)

```text
backend/
├── .env.example
├── package.json             # 스크립트: start, dev, test, test:rules, test:api, test:e2e, test:db
├── swagger.yaml             # API 명세 (OpenAPI)
├── migrations/
│   └── 202612160900_init.sql
├── scripts/
│   ├── migrate.sh           # 마이그레이션 적용 (schema_migrations 기록)
│   ├── reset-test-db.sh     # 테스트 DB 초기화 후 마이그레이션 (_test 이름만 허용)
│   ├── e2e-scenarios.mjs    # 시나리오 종합 테스트 (npm run test:e2e)
│   └── db-constraints.mjs   # DB 제약 검증 러너 (npm run test:db)
├── src/
│   ├── server.js
│   ├── app.js
│   ├── config/index.js
│   ├── db/
│   │   ├── pool.js
│   │   └── transaction.js
│   ├── docs/swagger-ui.js   # 개발 모드 전용 /api-docs
│   ├── middleware/
│   │   ├── authenticate.js
│   │   ├── cors.js
│   │   ├── request-logger.js
│   │   └── error-handler.js
│   ├── common/
│   │   ├── errors.js
│   │   ├── clock.js
│   │   ├── logger.js
│   │   └── mask.js           # 로그용 마스킹(이메일)
│   └── modules/
│       ├── health/          # health.routes, health.checks (DB·외부 API 항목)
│       ├── auth/            # auth.routes, .validator, .service, token.service, password, user.repository, session.repository
│       ├── categories/      # category.routes, .validator, .service, .rules, .repository
│       ├── schedules/       # schedule.routes(일정·회차 라우터), .validator, .service, .rules, .repository,
│       │                    # recurrence.rules, status.rules
│       └── shares/          # share.routes(공유 요청·공유·조회 가능 카테고리 라우터), .validator, .service, .rules, .repository
└── tests/
    ├── rules/               # category, share, schedule, recurrence, status, clock 규칙 테스트 (*.test.js)
    ├── api/                 # auth, categories, schedules, shares 등 API 통합 테스트와 authorization(SC-17), config, cors, health, error-format, swagger-ui
    ├── db/                  # _helpers.sql, auth·schedule·share.constraints.sql (제약 검증 95건)
    └── helpers/             # test-app.js(앱 기동·테스트 DB 초기화·고정 시계), api.js, fixtures.js, sc17.js
```

| 디렉토리 | 책임 | 근거 |
|---|---|---|
| `migrations/`, `scripts/migrate.sh`, `scripts/reset-test-db.sh` | 버전별 스키마 변경 SQL과 적용·테스트 DB 초기화 | PR-34 |
| `scripts/e2e-scenarios.mjs`, `scripts/db-constraints.mjs` | 시나리오 종합 테스트, DB 제약 검증 러너 | PR-23 |
| `swagger.yaml`, `src/docs/` | API 명세와 개발 모드 Swagger UI | PR-35 |
| `src/server.js`, `src/app.js` | 설정 검증 후 시작 / 미들웨어·라우터·오류 처리 조립(인증 필요한 라우터는 `protectedRouter` 하나에 붙임) | PR-10, PR-28, PR-32 |
| `src/config/` | 환경 변수 읽기와 검증의 유일한 위치 | PR-28, P-02 |
| `src/db/` | 커넥션 풀, 트랜잭션 헬퍼 | PR-13, PR-35 |
| `src/middleware/` | 토큰 검증과 세션 확인(1단계 권한), 허용 출처 검사(CORS), 요청 로그, 오류 응답 변환 | PR-10, PR-32, PR-33, PR-36, PR-37 |
| `src/common/` | 오류 클래스·코드, 현재 날짜 제공, 로거, 로그용 마스킹 | PR-21, PR-26, PR-33 |
| `modules/auth/` | 가입, 로그인, 토큰 발급과 갱신, 로그아웃, 가입 시 '기본' 생성, 이메일 정확 일치 조회 | FR-01, BR-01, BR-03, Q-10, PR-36 |
| `modules/categories/` | 카테고리 추가, 이름 수정, 삭제와 일정 이동 | FR-02, FR-03, BR-02, Q-08, Q-12 |
| `modules/schedules/` | 일정 CRUD, 완료, 드래그, 반복 회차, 상태, 목록 필터·정렬, 캘린더 조회 | FR-04~FR-12, FR-18, FR-19 |
| `modules/shares/` | 공유 요청, 승인·거절·철회, 공유 카테고리 변경, 취소·중단, 공유 범위 | FR-13~FR-17, PR-11 |
| `tests/` | 규칙 단위, API 통합, DB 제약 검증 SQL, 공용 헬퍼 | PR-23~PR-26 |

### 6.3 프론트엔드 (2026-12-18 실제 구조, `.jsx`/`.js`)

```text
frontend/
├── .env.example
├── index.html               # 화면 모드(data-theme)를 그리기 전에 정하는 스크립트 포함
├── vite.config.js           # 개발 서버 5173 고정, production 빌드의 https 검사
├── package.json             # 스크립트: dev, build, preview, test(vitest run), test:coverage
├── tests/                   # vitest 단위 테스트: date, calendarLayout, filterTree, scheduleForm, schedulesApi,
│                            # client, logger, theme, share-category-text (*.test.js)
└── src/
    ├── main.jsx
    ├── App.jsx                                      # 라우트: /login, /calendar, /list, /schedules/new, /schedules/:scheduleId, /categories, /share/*
    ├── AppShell.jsx (+ .css)                        # 로그인 후 공통 틀(NavBar + Outlet)
    ├── api/
    │   ├── client.js                                # Authorization 헤더, 401 갱신, Web Locks
    │   ├── config.js                                # VITE_API_BASE_URL 읽기
    │   ├── auth.js
    │   ├── categories.js
    │   ├── schedules.js
    │   ├── shares.js
    │   └── visibleCategories.js
    ├── features/
    │   ├── auth/                                    # AuthContext.jsx, RequireAuth.jsx, LoginPage.jsx (WF-01)
    │   ├── schedules/
    │   │   ├── scheduleMeta.js
    │   │   ├── list/ScheduleListPage.jsx            # WF-02
    │   │   ├── calendar/                            # WF-03: CalendarPage, MonthView, TimeGridView, MiniCalendar,
    │   │   │                                        #   ScheduleChip(WF 3.3), useCalendarDrag, useOccurrences, useMediaQuery
    │   │   ├── form/                                # ScheduleFormPage(WF-04), RecurrenceConfirmDialog(WF-09), scheduleForm.js
    │   │   └── filter/                              # OwnerCategoryFilter(WF 3.2), filterTree.js, useScheduleFilter.js
    │   ├── categories/                              # CategoryPage(WF-05), CategoryDeleteDialog(WF-10), errorText.js
    │   └── shares/                                  # SharePage(탭 컨테이너), SentRequestsTab(WF-06),
    │                                                #   ReceivedRequestsTab(WF-07), SharedManageTab(WF-08), errorText.js, useIsMobile.js
    ├── components/                                  # BottomSheet, Dialog, NavBar, ThemeToggle (각 .css 포함)
    ├── hooks/                                       # 비어 있음 (.gitkeep)
    ├── utils/                                       # date.js, calendarLayout.js, logger.js, theme.js (.gitkeep 남아 있음)
    └── styles/                                      # tokens.css(디자인 토큰, 다크 모드), global.css, components.css
```

| 디렉토리 | 책임 | 근거 |
|---|---|---|
| `src/App.jsx`, `src/AppShell.jsx`, `src/main.jsx` | 라우팅, 비로그인 시 WF-01로 이동(`RequireAuth`), 공통 틀과 내비게이션 배치 | PR-15, FR-01의 3번 |
| `vite.config.js`, `index.html` | Vite 빌드와 개발 서버 설정(개발 서버 포트 5173 고정), production 빌드의 API 주소 검사, 화면 모드 초기 적용 | PR-28 |
| `src/api/` | 기능 영역별 HTTP 호출, 오류 형식 변환, 액세스 토큰 메모리 보관과 만료 시 갱신 | PR-15, PR-32, PR-36 |
| `features/auth/` | 로그인·가입 화면, 로그인 사용자 전역 상태, 인증 가드 | FR-01 |
| `features/schedules/` | 목록, 캘린더(월·주·일, 미니 달력, 드래그), 등록·수정, 반복 확인, 사용자·카테고리 선택 패널, 일정 칩(색상·첫 글자) | FR-04~FR-12, FR-18, FR-19, VR-11, VR-12 |
| `features/categories/` | 카테고리 관리, 삭제 경고 | FR-02, FR-03 |
| `features/shares/` | 보낸 요청, 받은 요청, 공유 관리 탭 | FR-13~FR-17 |
| `components/` | 도메인을 모르는 공용 UI(대화상자, 하단 시트, 내비게이션 바, 화면 모드 전환 버튼) | PR-15, WF 3.1절 |
| `hooks/`, `utils/` | 공용 훅(현재 없음), 날짜 표시 형식, 캘린더 배치 계산, 로거, 화면 모드(서버 규칙 계산 아님) | PR-12, PR-16 |
| `styles/` | 디자인 토큰, 전역 스타일, 공용 버튼·입력 모양, 반응형 기준 너비(360px, 1280px) | NFR-01, PR-06 |
| `tests/` | vitest 단위 테스트 | PR-23 |

### 6.4 기능 영역별 배치

| 기능 영역 | 백엔드 모듈 | 프론트엔드 기능 폴더 | 화면 | FR |
|---|---|---|---|---|
| 인증 | `modules/auth` | `features/auth` | WF-01 | FR-01 |
| 카테고리 | `modules/categories` | `features/categories` | WF-05, WF-10 | FR-02, FR-03 |
| 일정 (반복 포함) | `modules/schedules` | `features/schedules` | WF-02, WF-03, WF-04, WF-09 | FR-04~FR-12, FR-18, FR-19 |
| 공유 | `modules/shares` | `features/shares` | WF-06, WF-07, WF-08 | FR-13~FR-17 |

## 7. 문서 추적표

### 7.1 원칙과 근거

| 원칙 | 제목 | 근거 |
|---|---|---|
| PR-01 | 문서 기준, 번호 추적 | PRD 7절, 8절, 도메인 정의서 8절, 9절 |
| PR-02 | 서버가 최종 판정 | NFR-03, NFR-05, FR-05의 3번, SC-17 |
| PR-03 | 화면과 독립된 API | NFR-05, PRD 2절, VR-11 |
| PR-04 | 구성 요소 1+1+1 | PRD 2절, 4절, 5절, 6절, NFR-02 |
| PR-05 | 기능 영역 분할, 기능 단위 완성 | 도메인 정의서 3절, PRD 3절, 5절, 7절 |
| PR-06 | 하나의 반응형 화면 코드 | NFR-01, PRD 7절, SC-18, WF 5절 |
| PR-07 | 미결정 사항 비확정 | P-01~P-03, PRD 9절 |
| PR-08 | 백엔드 의존 방향 | NFR-03, NFR-05 |
| PR-09 | 규칙은 rules 한 곳 | BR-02, Q-05, Q-06, PRD 7절 |
| PR-10 | 2단계 권한 검사 | NFR-03, BR-01, BR-04, FR-01의 3번, FR-03, FR-06의 3번, FR-12의 3번, FR-13의 6번, FR-14의 4번, FR-16의 4번, FR-17 |
| PR-11 | 공유 범위 쿼리 한정 | BR-12, SH-01, Q-07, VR-01~VR-03, FR-05의 4번, FR-15의 1번 |
| PR-12 | 회차·상태·필터 서버 계산 | BR-07~BR-09, ST-01~ST-04, VR-05~VR-08, VR-10, Q-01~Q-04, Q-09, NFR-05, PRD 4절 |
| PR-13 | 요청당 트랜잭션 하나 | BR-03, BR-11, Q-03, Q-06, Q-08, PRD 3절 |
| PR-14 | 모듈 간 의존 | Q-12, BR-12 |
| PR-15 | 프론트엔드 의존 방향 | NFR-05, WF 3.1절 |
| PR-16 | 프론트엔드는 표시 규칙만 | VR-09, VR-11, VR-12, Q-03, Q-08, Q-14, FR-04, FR-13의 2번, FR-15의 5번 |
| PR-17 | 도메인 용어 대응표 | 도메인 정의서 2절, 5절, 6절, BR-09, BR-12, BR-13, Q-04, Q-10 |
| PR-18 | 파일·식별자 표기 | WF 1절, PR-17 |
| PR-19 | DB 객체 이름 | PR-17, PR-34 |
| PR-20 | API 경로·데이터 형식 | NFR-05, BR-05, ST-02, P-02, 6절 상태도 |
| PR-21 | 오류 코드·규칙 주석 | 도메인 정의서 9절, PR-01 |
| PR-22 | 커밋 메시지 | PR-01, PR-05 |
| PR-23 | 테스트 층과 명령 | PRD 5절, 9절, NFR-01, SC-18 |
| PR-24 | FR·SC와 테스트 연결 | PRD 3절, 9절, 시나리오 4절, FR-06의 1번 |
| PR-25 | SC-17 권한 위반 테스트 | SC-17, NFR-03, PRD 7절, FR-03, FR-13의 6번, FR-17 |
| PR-26 | 시계 주입 | ST-01~ST-04, Q-01, Q-02, VR-05, P-02 |
| PR-27 | 2일 테스트 우선순위 | PRD 5절, 7절, 9절 |
| PR-28 | 환경 설정 | P-02, P-03, NFR-05, NFR-06 |
| PR-29 | 비밀 값 관리 | NFR-04 |
| PR-30 | 인증 정보 보호 | NFR-04, FR-01의 2번, Q-10, P-03 |
| PR-31 | 입력 검증, SQL 바인딩 | NFR-05, BR-10, VR-08, PR-10 |
| PR-32 | 오류 응답 | PRD 3절, FR-05의 3~4번, FR-12의 4번, FR-14의 4번, BR-02, Q-05 |
| PR-33 | 로깅 | NFR-03, NFR-04, SC-17, P-03 |
| PR-34 | 마이그레이션 | BR-02, Q-05, Q-06, PRD 5절 |
| PR-35 | 헬스 체크, 배포 중립 | P-03, PRD 4절 |
| PR-36 | JWT 인증 | NFR-06, NFR-05, FR-01의 5~11번, SC-17 |
| PR-37 | 호스트 분리 배포 | NFR-07, NFR-06, NFR-05, NFR-04, SC-17 |
| PR-38 | 보안 점검 조치와 잔여 위험 | NFR-03, NFR-04, NFR-06, P-03, 8-plan.md 보안 점검 조치 |

### 7.2 변경 이력

| 버전 | 날짜 | 변경 내용 |
|---|---|---|
| 0.13 | 2026-12-18 | 구현 반영(코드가 진실): 6.1~6.3절 디렉토리를 실제 구조로 교체(backend `scripts/`, `src/docs`, `swagger.yaml`, `tests/db`, frontend `AppShell`, `tests/`, `components/`, `features/*` 파일), PR-14에 공유 범위 선택 함수(`narrowToVisible`, `selectVisibleCategoryIds`)의 `schedule.rules` 위치와 현재 모듈 간 의존 기록, 2.1·2.3절 레이어 표(rules의 import 범위, authenticate의 auth 모듈 의존, AppShell), PR-18 예시·WF 주석 규칙, PR-23 테스트 층 확장(test:db, test:e2e, vitest), PR-28 JWT_SECRET 길이와 CORS `*` 금지, PR-31·32·33·34·35·36의 구현 사항(일자 범위, 본문 오류 400, 로그 마스킹, 마이그레이션 스크립트, Swagger UI, Web Locks, no-store), PR-38 추가(보안 점검 조치와 잔여 위험 R-01~R-06) |
| 0.12 | 2026-12-17 | 구현 반영(BE-01~BE-12): PR-28 환경 변수 표에 `NODE_ENV`, DB·서명 키 필수 값, `EXTERNAL_HEALTH_CHECKS` 추가, PR-35 헬스 체크를 DB·외부 API 항목별 확인과 지연 시간, 장애 시 503으로 확장, 6.2절 디렉토리에 `common/mask.js`, `health.checks.js`, 테스트 헬퍼 반영 |
| 0.11 | 2026-12-16 | P-03 일부 확정 반영(PRD v0.13): 배포 대상 Vercel, 컨테이너 미사용을 PR-35 부근에 기록. 배포 범위 등은 미결 유지 |
| 0.10 | 2026-12-16 | U-01~U-06 확정 반영(Q-15~Q-20): PR-10의 인증 제외 목록에 토큰 갱신과 로그아웃 추가, PR-36의 FR-01 번호 범위 갱신. PRD v0.12 기준 |
| 0.9 | 2026-12-16 | P-02 확정(한국 시간, `APP_TIMEZONE` 기본값 `Asia/Seoul`): PR-26, PR-28, PR-20 문구 갱신. PR-28이 허용 출처를 필수 값으로 적어 기본값 표와 어긋나던 불일치 수정. PRD v0.11 기준 |
| 0.8 | 2026-12-16 | 프론트엔드 빌드 도구를 Vite로 확정(사용자 결정): `VITE_API_BASE_URL`(개발 기본값 http), `vite.config.js`, 포트 고정 방식 반영. 점검에서 발견한 불일치 수정: PR-25의 SC-17 행 수, PR-36의 FR-01 번호 범위, PR-32의 403 정의. PRD v0.10 기준 |
| 0.7 | 2026-12-16 | 개발 환경 포트를 확정(백엔드 `PORT` 3000, 프론트엔드 개발 서버 5173)하고 환경 변수 기본값 표에 `PORT`와 개발 서버 포트를 추가, 두 포트와 CORS·API 주소 기본값의 연결 규칙 명시 |
| 0.6 | 2026-12-16 | 프론트엔드와 백엔드를 서로 다른 사이트에 배포하도록 변경(사용자 결정): 쿠키를 쓰지 않고 리프레시 토큰을 본문으로 주고받도록 PR-36, PR-37 수정, XSS 방어 원칙 추가, COOKIE_* 환경 변수 삭제, PRD v0.9 기준 |
| 0.5 | 2026-12-16 | 도메인 미정에 맞춰 환경 변수 기본값 표를 PR-28에 추가하고, 운영 도메인은 배포 때 환경 변수로만 지정한다고 PR-37에 명시 |
| 0.4 | 2026-12-16 | 프론트엔드와 백엔드를 같은 상위 도메인의 서로 다른 호스트에 배포하도록 확정(사용자 결정): PR-37 추가, PR-36의 쿠키 속성과 허용 출처 문구 정리, cors 미들웨어 추가, PRD v0.7 기준 |
| 0.3 | 2026-12-16 | 액세스·리프레시 토큰 수명을 환경 변수(`JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`, 제안)로 설정하도록 변경: PR-28, PR-36, PRD v0.6 기준 |
| 0.2 | 2026-12-16 | 인증을 JWT 액세스 토큰과 회전형 리프레시 토큰으로 확정(사용자 결정): PR-36 추가, PR-30 갱신, auth 모듈과 미들웨어, api 클라이언트의 책임 갱신, PRD v0.5 기준 |
| 0.1 | 2026-12-16 | 최초 초안 작성 (도메인 정의서 v0.4, PRD v0.4, 사용자 시나리오 v0.3, 와이어프레임 v0.3 기준) |
