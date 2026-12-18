# TCalendar 기술 아키텍처 다이어그램 (초안)

> **버전 0.5** (최종 수정일: 2026-12-18, 승인 전). 변경 이력은 7.2절에 기록한다.
> **기준 문서**: [도메인 정의서](./1-domain-definition.md) v0.6, [PRD](./2-prd.md) v0.13, [사용자 시나리오](./3-user-scenario.md) v0.10, [와이어프레임](./4-wireframes.md) v0.9, [구조 설계 원칙](./5-project-principle.md) v0.13. 내용이 다르면 도메인 정의서, PRD, 시나리오, 와이어프레임, 구조 설계 원칙, 이 문서 순으로 따른다.
> **구현 반영(2026-12-18)**: 2절(백엔드 모듈·의존), 3절(프론트엔드 구조), 4절(데이터 모델)은 실제 코드의 import와 라우터 조립(`backend/src/app.js`, `frontend/src/App.jsx`)을 확인해 맞췄다. 5절 시퀀스는 인수 기준 기준의 흐름이며 코드와 같은 동작을 그린다.
> 규칙은 번호(NFR, FR, BR, ST, SH, VR, Q, SC, WF, PR, P)로만 참조한다. "FR-01의 5번"은 PRD 인수 기준이다. 시퀀스의 동작은 인수 기준과 같으며 새 동작을 만들지 않는다.
> 확정된 기술은 React 19(Vite), Node.js 26 + Express, PostgreSQL 17뿐이다(NFR-02). **(제안)** 은 기준 문서에 없어 이 문서가 제안하는 내용이다. 배포 대상은 Vercel, 컨테이너(Docker)는 쓰지 않는다고 P-03에 기록되었으나 배포 범위와 운영 도메인, 호스팅 구성은 미정이므로 이 문서의 다이어그램은 호스팅을 그리지 않는다(P-03).
> API 엔드포인트 목록, 요청·응답 스키마, DB 테이블·컬럼 정의는 범위 밖이다. 시퀀스의 메시지는 동작 이름만 적는다.

## 1. 시스템 컨텍스트와 배포 구성

### 1.1 시스템 컨텍스트 (운영 구성, 호스팅 미정)

```mermaid
flowchart LR
  USER(["사용자"])
  subgraph CLIENT ["클라이언트"]
    WEB["웹 브라우저<br/>React 19 SPA (Vite 빌드 산출물)<br/>액세스 토큰: 메모리<br/>리프레시 토큰: localStorage"]
    MOBILE["향후 모바일 앱 (이번 범위 밖)<br/>리프레시 토큰: 보안 저장소"]
  end
  subgraph SITEA ["사이트 A: 프론트엔드 호스트 (도메인, 호스팅 미정 P-03)"]
    FEHOST["정적 파일 제공<br/>새로고침 경로 처리는 호스트 설정"]
  end
  subgraph SITEB ["사이트 B: 백엔드 API 서버 (도메인, 호스팅 미정 P-03)"]
    API["Node.js 26 + Express<br/>단일 프로세스, /api/v1<br/>허용 출처 검사, JWT 검증"]
  end
  DB[("PostgreSQL 17<br/>단일 데이터베이스")]
  USER --> WEB
  USER -.-> MOBILE
  WEB -->|"정적 파일 요청 (HTTPS 제안)"| FEHOST
  WEB -->|"JSON API, Authorization Bearer, Origin 헤더, 쿠키 없음"| API
  MOBILE -.->|"같은 API, Origin 없음, 쿠키 없음"| API
  API -->|"db/pool 커넥션 풀 하나"| DB
```

- 두 호스트는 서로 다른 사이트이며 백엔드는 프론트엔드 정적 파일을 제공하지 않는다(NFR-07, PR-37). 인증은 쿠키 없이 `Authorization` 헤더와 응답 본문의 토큰으로만 한다(NFR-06, PR-36).
- 구성 요소는 프론트엔드 1, 백엔드 1, DB 1이다(PR-04). 캐시, 메시지 큐, 로드 밸런서, API 게이트웨이는 두지 않는다.
- 운영 API의 HTTPS는 NFR-04(제안)와 P-03으로 정한다. 운영의 허용 출처와 API 주소는 배포 때 환경 변수로만 지정한다(PR-28, PR-37).

### 1.2 개발 환경과 환경 변수

```mermaid
flowchart LR
  BROWSER["브라우저<br/>출처 http://localhost:5173"]
  subgraph DEV ["개발 기기 (development)"]
    VITE["Vite 개발 서버<br/>http://localhost:5173, strictPort"]
    EXP["Express API 서버<br/>http://localhost:3000, PORT 3000"]
    PGDEV[("PostgreSQL 17<br/>개발 DB")]
    PGTEST[("PostgreSQL 17<br/>test 전용 DB (_test)")]
    TESTS["테스트 러너<br/>backend: node:test, test:e2e, test:db<br/>frontend: vitest"]
  end
  BROWSER -->|"화면 로드"| VITE
  BROWSER -->|"VITE_API_BASE_URL = http://localhost:3000/api/v1"| EXP
  BROWSER -.->|"개발 모드 전용 /api-docs (Swagger UI)"| EXP
  EXP -->|"CORS_ALLOWED_ORIGINS = http://localhost:5173"| BROWSER
  EXP --> PGDEV
  TESTS -.->|"createApp으로 앱 기동, TEST_DATABASE_URL만 사용 (PR-23)"| PGTEST
```

| 환경 변수 | development | test | production | 근거 |
|---|---|---|---|---|
| `PORT` | `3000` | `3000`(기본값) | 배포 때 지정 | PR-28 |
| 프론트엔드 개발 서버 포트 | `5173` (Vite `server.port`, `strictPort`) | - | - | PR-28 |
| `VITE_API_BASE_URL` | `http://localhost:3000/api/v1` | - | 기본값 없음, 빌드 때 `https://` 주소 | PR-28, PR-37 |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | 빈 목록 | 빈 목록, 배포 때 지정 | PR-28, PR-37 |
| `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL` | `15m`, `14d` | 짧은 값으로 바꿔 테스트 | `15m`, `14d` | NFR-06, PR-36 |
| `APP_TIMEZONE` | `Asia/Seoul` | `Asia/Seoul` | `Asia/Seoul` | P-02, PR-26 |
| `JWT_SECRET` | 기본값 없음, 없으면 시작하지 않음 | 같음 | 같음, 32자 이상 | PR-28, PR-29, PR-38 |
| `DATABASE_URL` / `TEST_DATABASE_URL` | `DATABASE_URL` 필수 | `TEST_DATABASE_URL` 필수(이름이 `_test`로 끝남) | `DATABASE_URL`, 배포 때 지정 | PR-28, PR-34 |
| `NODE_ENV` | `development`(기본) | `test` | `production`(빠뜨리면 development로 동작, 잔여 위험 R-04) | PR-28, PR-38 |
| `EXTERNAL_HEALTH_CHECKS` | 빈 목록 | 빈 목록 | 배포 때 지정 | PR-35 |

- 백엔드 `PORT`를 바꾸면 `VITE_API_BASE_URL`을, 프론트엔드 포트를 바꾸면 `CORS_ALLOWED_ORIGINS`를 함께 바꾼다. 환경 변수는 백엔드 `src/config`에서만 읽고 시작할 때 검증한다(PR-28).

## 2. 백엔드 레이어 구조

### 2.1 레이어와 허용 의존 방향 (모듈 하나 기준)

```mermaid
flowchart TB
  subgraph APPL ["src/server.js, src/app.js"]
    MW["middleware<br/>request-logger, cors, authenticate, error-handler<br/>(app.js: nosniff 헤더, JSON 100kb, 개발 모드 /api-docs)"]
  end
  subgraph MODULE ["modules/영역"]
    ROUTES["영역.routes<br/>URL 연결, 인증 미들웨어 적용, 응답 변환"]
    VALID["영역.validator<br/>입력 형식 검증 (PR-31)"]
    SVC["영역.service<br/>유스케이스, 권한·규칙 판정 호출, 트랜잭션"]
    RULES["이름.rules<br/>순수 함수 (BR, ST, SH, VR)"]
    REPO["영역.repository<br/>바인딩 SQL, 행 변환"]
  end
  subgraph INFRA ["공용"]
    DBPOOL["db/pool, db/transaction"]
    COMMON["common/errors, clock, logger, mask"]
    CONFIG["config"]
  end
  MW -->|"app 조립, 라우터 단위 authenticate"| ROUTES
  ROUTES --> VALID
  ROUTES --> SVC
  SVC --> RULES
  SVC --> REPO
  REPO --> DBPOOL
  SVC -->|"트랜잭션 시작과 끝"| DBPOOL
  ROUTES & SVC & REPO & MW --> COMMON
  SVC & MW --> CONFIG
```

- 금지: 역방향 import, routes의 repository 직접 호출, repository 밖의 SQL, service의 `req`/`res` 접근(PR-08), rules의 DB·Express·config·common·현재 시각 접근과 다른 모듈 import(PR-09, PR-14, PR-26), repository의 다른 repository 호출과 권한 판정(구조 원칙 2.1절). rules는 같은 모듈의 rules만 import한다(예: `schedule.rules`, `status.rules` → `recurrence.rules`). validator는 같은 모듈 rules의 상수(길이 상한, 정렬 기준, 상태 목록)를 import한다.
- 인증 미들웨어는 가입, 로그인, 갱신, 로그아웃, 헬스 체크를 뺀 라우터에 라우터 단위로 건다(PR-10). `app.js`는 `protectedRouter` 하나에 authenticate를 걸고 모든 업무 라우터를 그 아래에 붙인다. 실행 순서는 nosniff 헤더, request-logger, cors, JSON 파서, 헬스·인증 라우터, `protectedRouter`(authenticate 후 업무 라우터), 404 처리, error-handler이며 5.9절에 그렸다. 오류 응답은 error-handler 한 곳에서 만든다(PR-32).

### 2.3 라우터 조립과 인증 적용 (구현)

경로는 `backend/src/app.js`의 마운트 기준이며 요청·응답 스키마와 개별 엔드포인트는 `backend/swagger.yaml`이 정한다(개발 모드 `/api-docs`).

| 마운트 경로 | 라우터(모듈) | 인증 | 서비스 |
|---|---|---|---|
| `/api/health` | `health.routes` (health) | 없음 | `health.checks`(DB, 외부 API) |
| `/api/v1/auth` | `auth.routes` (auth): 가입, 로그인, 갱신, 로그아웃. 응답 `Cache-Control: no-store` | 없음(갱신·로그아웃은 본문의 리프레시 토큰으로 식별) | `auth.service` |
| `/api/v1/categories` | `category.routes` | authenticate | `category.service` |
| `/api/v1/schedules` | `createScheduleRouter`(schedules): 목록, 등록, 단건, 수정, 삭제, 완료·해제, 회차 완료·해제, 이동 | authenticate | `schedule.service` |
| `/api/v1/occurrences` | `createOccurrenceRouter`(schedules): 캘린더용 회차 조회 | authenticate | `schedule.service` |
| `/api/v1/share-requests` | `createShareRequestRouter`(shares): 목록, 요청, 승인, 거절, 철회 | authenticate | `share.service` |
| `/api/v1/shares` | `createShareRouter`(shares): 목록, 취소, 중단, 공유 카테고리 변경 | authenticate | `share.service` |
| `/api/v1/visible-categories` | `createVisibleCategoryRouter`(shares): 필터용 조회 가능 카테고리 | authenticate | `share.service` |

### 2.2 모듈과 모듈 간 의존 (PR-14)

```mermaid
flowchart LR
  subgraph AUTHM ["modules/auth"]
    AR["auth.routes, auth.validator"] --> AS["auth.service"]
    AS --> TS["token.service"]
    AS --> UR["user.repository"]
    AS --> SR["session.repository"]
  end
  subgraph CATM ["modules/categories"]
    CR["category.routes, validator"] --> CS["category.service"]
    CS --> CRU["category.rules"]
    CS --> CREPO["category.repository"]
  end
  subgraph SCHM ["modules/schedules"]
    SCR["schedule.routes, validator"] --> SCS["schedule.service"]
    SCS --> SCRU["schedule.rules, recurrence.rules, status.rules"]
    SCS --> SCREPO["schedule.repository"]
  end
  subgraph SHM ["modules/shares"]
    SHR["share.routes, validator"] --> SHS["share.service"]
    SHS --> SHRU["share.rules"]
    SHS --> SHREPO["share.repository<br/>공유 범위 함수 (PR-11)"]
  end
  HR["modules/health/health.routes, health.checks<br/>인증 없음, DB·외부 API 상태와 지연 시간"]
  AUTHN["middleware/authenticate"]
  CS -->|"공유 여부 Q-12"| SHREPO
  SCS -->|"공유 범위 PR-11"| SHREPO
  SHS -->|"이메일 정확 일치 Q-10, 소유자 잠금"| UR
  AS -->|"가입 시 기본 생성 BR-03"| CREPO
  CS -->|"일정을 기본으로 이동 Q-08"| SCREPO
  SCS -->|"기본 카테고리 적용 BR-03, 카테고리 조회"| CREPO
  SHS -->|"승인 카테고리의 소유 확인 BR-11"| CREPO
  AUTHN -->|"토큰 검증"| TS
  AUTHN -->|"sid 세션 확인"| SR
```

- 모든 화살표는 2026-12-18 현재 코드의 import와 일치한다(서비스→다른 모듈 저장소, 미들웨어→auth 모듈). 이전 판(v0.4)에서 점선으로 제안했던 의존(A-02, A-04)은 구현이 같은 방식으로 확정했다. 서비스가 다른 모듈의 서비스를 부르는 경우, 저장소가 다른 모듈을 부르는 경우, routes나 rules가 다른 모듈을 import하는 경우는 없다(PR-14). `schedule.rules`와 `status.rules`가 같은 모듈의 `recurrence.rules`를 import하는 것은 모듈 안 의존이라 그림에 그리지 않았다.
- 공유 범위 교집합 함수(`narrowToVisible`, `selectVisibleCategoryIds`)는 `schedule.rules`에 있어 `share.rules`와 무관하다(PR-11, PR-14).

## 3. 프론트엔드 구조

```mermaid
flowchart TB
  MAIN["main.jsx"] --> APP["App.jsx<br/>라우트 정의: /login, /calendar, /list,<br/>/schedules/new, /schedules/:scheduleId,<br/>/categories, /share/*"]
  APP --> SHELL["AppShell.jsx<br/>로그인 후 공통 틀 (NavBar + Outlet)<br/>App은 AuthProvider로 전체를 감싸고 RequireAuth로 가드"]
  subgraph FEAT ["features (서로 import 금지)"]
    FA["auth<br/>AuthContext (로그인 사용자, 유일한 전역 상태),<br/>RequireAuth (인증 가드), LoginPage WF-01"]
    FS["schedules<br/>list WF-02, calendar WF-03 (월·주·일, MiniCalendar, 드래그),<br/>form WF-04, RecurrenceConfirmDialog WF-09,<br/>filter: OwnerCategoryFilter WF 3.2, ScheduleChip WF 3.3"]
    FC["categories<br/>CategoryPage WF-05,<br/>CategoryDeleteDialog WF-10"]
    FSH["shares<br/>SharePage, SentRequestsTab WF-06,<br/>ReceivedRequestsTab WF-07, SharedManageTab WF-08"]
  end
  subgraph SHARED ["공용 (도메인 무관)"]
    COMP["components<br/>Dialog, BottomSheet, NavBar, ThemeToggle"]
    UTIL["utils<br/>date, calendarLayout, logger, theme<br/>(hooks/는 비어 있음, 훅은 각 기능 폴더 안)"]
  end
  subgraph APIL ["api (React import 금지)"]
    AMOD["auth.js, categories.js, schedules.js,<br/>shares.js, visibleCategories.js"]
    CLIENT["client.js (+ config.js)<br/>Authorization 헤더 첨부, 쿠키 미사용,<br/>오류 형식 변환, 401 시 갱신 1회,<br/>탭 사이 갱신 직렬화(Web Locks)"]
  end
  BACKEND[("백엔드 API<br/>VITE_API_BASE_URL")]
  APP --> FA & SHELL
  SHELL --> FS & FC & FSH
  SHELL --> COMP
  FA & FS & FC & FSH --> COMP
  FA & FS & FC & FSH --> UTIL
  COMP --> UTIL
  FA & FS & FC & FSH --> AMOD
  AMOD --> CLIENT
  AMOD --> UTIL
  CLIENT -->|"HTTP"| BACKEND
  CLIENT -.->|"setAuthFailureHandler 콜백: 갱신 실패 알림"| FA
```

- 의존은 앱 셸, features, (components, api, utils, hooks) 한 방향이다(PR-15). components는 api와 features를 import하지 않고(utils는 가능), utils는 api를 import하지 않는다. api는 React를 import하지 않으며 utils(`logger`)만 쓴다. `AppShell`은 로그인 사용자 정보(`features/auth`)를 아는 조립 계층이라 `components/` 밖에 있다.
- 회차, 상태, 필터·정렬은 서버 결과를 그대로 쓴다(PR-12). 프론트엔드는 VR-09, VR-11, VR-12, 확인 대화상자(WF-09, WF-10), Q-14와 화면 배치 계산(`utils/calendarLayout`)만 담당한다(PR-16).
- 갱신 실패 시 WF-01 이동(FR-01의 7번)은 `AuthContext`가 시작할 때 `api/client`에 `setAuthFailureHandler` 콜백을 등록하는 방식으로 구현되었다(A-03의 제안과 같음).
- 알려진 차이: `ScheduleFormPage`가 카테고리 목록을 `api/categories.js` 대신 `api/client`의 `request('GET', '/categories')`로 직접 부른다. 계층 방향은 지키지만 api 함수를 쓰는 규칙(PR-15)과는 맞지 않아 후속 정리 대상이다.

## 4. 데이터 모델 개념도

```mermaid
erDiagram
  "사용자" ||--|{ "카테고리" : "소유"
  "사용자" ||--o{ "일정" : "소유"
  "카테고리" ||--o{ "일정" : "분류"
  "사용자" ||--o{ "공유 요청" : "보냄"
  "사용자" ||--o{ "공유 요청" : "받음"
  "공유 요청" ||--o| "공유" : "승인 시 생성"
  "공유" }o--|{ "카테고리" : "공유 대상"
  "사용자" ||--o{ "인증 세션" : "로그인마다 생성"
  "일정" ||--o{ "회차 완료 기록" : "반복 일정의 회차별 완료"
```

- 사용자, 카테고리, 일정, 공유 요청, 공유와 그 관계는 도메인 정의서 3절 그대로다.
- **인증 세션**은 로그인 한 번(기기 하나)에 하나다. 리프레시 토큰은 해시로만 보관하고, 액세스 토큰의 `sid`가 세션을 가리키며, 로그아웃과 재사용 탐지 때 폐기된다(NFR-06, PR-36, FR-01의 5번, 8번, 9번). 교체된 토큰 해시의 보관 방식은 DB 설계 문서에서 정한다(PR-34).
- 회차는 저장된 엔티티가 아니다(BR-09). 회차별 완료 기록(Q-02, PR-17의 `occurrenceCompletion`)은 `docs/7-erd.md`와 마이그레이션에서 `occurrence_completions` 테이블이므로 개념도에 함께 그렸다(도메인 정의서 3절은 일정의 속성으로 다룬다). 인증 세션의 리프레시 토큰 이력은 `refresh_tokens` 테이블이다. 테이블·컬럼 정의는 7-erd.md를 따른다.

## 5. 시퀀스 다이어그램

업무 요청은 `Authorization: Bearer` 헤더로 보내며, cors와 authenticate 통과는 5.9절 외에는 생략한다. 화면에서 서버로 가는 호출은 모두 `api/client`를 거친다. "거부"는 오류를 알리고 데이터를 바꾸지 않는 것이다(PRD 3절). 상태 코드는 PR-32가 정한 것만 적는다.

### 5.1 로그인, 토큰 발급, 만료 시 갱신, 갱신 실패 시 WF-01 이동

근거: FR-01의 1번, 2번, 6번, 7번, 10번, PR-30, PR-36, SC-02, WF-01

```mermaid
sequenceDiagram
  actor U as 사용자
  participant P as 화면 (features, App)
  participant C as api/client
  participant MW as authenticate
  participant A as auth 모듈
  participant M as 다른 모듈 (예: schedules)
  participant DB as PostgreSQL 17
  U->>P: 이메일, 비밀번호 입력 (WF-01)
  P->>C: 로그인
  C->>A: 로그인 요청 (본문)
  A->>DB: 이메일로 사용자 조회 후 비밀번호 해시 대조
  alt 식별자 없음 또는 비밀번호 불일치
    A-->>C: 거부 (두 경우를 구분하지 않음, FR-01의 2번)
  else 인증 성공
    A->>DB: 인증 세션 생성, 리프레시 토큰 해시 저장
    A-->>C: 액세스 토큰(sub, sid, iat, exp)과 리프레시 토큰 (응답 본문)
    C->>C: 액세스 토큰은 메모리, 리프레시 토큰은 localStorage
  end
  Note over C,A: 새로고침이나 재방문으로 메모리에 액세스 토큰이 없으면 아래 갱신 흐름으로 로그인을 유지한다 (FR-01의 10번)
  Note over C,A: 같은 브라우저의 여러 탭은 Web Locks로 갱신을 한 번에 하나씩 하고, 잠금을 얻은 뒤 최신 리프레시 토큰을 읽는다 (재사용 오탐 방지, PR-36)
  P->>C: 업무 요청
  C->>MW: 요청 + 액세스 토큰
  MW-->>C: 401 (액세스 토큰 만료)
  Note over C: 동시에 실패한 요청은 갱신 한 번으로 합친다 (PR-36)
  C->>A: 갱신 요청 (본문에 리프레시 토큰)
  A->>DB: 해시로 세션과 토큰 상태 조회
  alt 유효
    A->>DB: 새 리프레시 토큰 해시로 교체 (회전)
    A-->>C: 새 액세스 토큰, 새 리프레시 토큰
    C->>MW: 원래 요청 재전송 (한 번만)
    MW->>DB: sid 세션 유효 확인
    MW->>M: 통과 (인증 사용자 id)
    M-->>C: 정상 응답
    C-->>P: 결과 표시 (사용자는 알아차리지 못함)
  else 만료, 폐기, 이미 교체된 토큰
    A-->>C: 거부 (교체된 토큰이면 5.2절)
    C->>C: 보관한 토큰 삭제
    C-->>P: 갱신 실패 알림
    P->>U: WF-01로 이동 (FR-01의 7번)
  end
```

- 갱신 요청은 만료된 액세스 토큰 상태에서 오므로 authenticate를 거치지 않게 그렸다(FR-01의 6번). 갱신과 로그아웃은 PR-10의 인증 제외 목록에 있다(Q-15).

### 5.2 리프레시 토큰 회전과 재사용 탐지, 로그아웃과 sid 세션 확인

근거: FR-01의 5번, 8번, 9번, NFR-06, PR-10, PR-36, SC-02, SC-17의 9번, 10번

```mermaid
sequenceDiagram
  participant D1 as 기기 1
  participant X as 이전 토큰 보유자
  participant D2 as 기기 2
  participant A as auth 모듈
  participant MW as authenticate
  participant DB as PostgreSQL 17
  Note over D1,DB: 회전 (세션 S1, 리프레시 토큰 R1)
  D1->>A: 갱신 요청 (R1)
  A->>DB: R1 해시 조회, 세션 S1의 현재 토큰인지 확인
  A->>DB: R1을 교체됨으로 기록하고 R2 해시 저장
  A-->>D1: 새 액세스 토큰(sid S1), R2
  Note over X,DB: 재사용 탐지 (FR-01의 9번)
  X->>A: 갱신 요청 (이미 교체된 R1)
  A->>DB: R1 해시 조회, 교체된 토큰으로 판정
  A->>DB: 세션 S1 폐기
  A-->>X: 거부
  D1->>MW: 업무 요청 (sid S1 액세스 토큰)
  MW->>DB: sid S1 세션 확인
  MW-->>D1: 401 (폐기된 세션, R2 갱신도 실패하여 WF-01)
  Note over D1,DB: 로그아웃 (기기 1은 다시 로그인한 세션 S3, 기기 2는 세션 S2)
  D1->>A: 로그아웃 요청 (본문에 리프레시 토큰)
  A->>DB: 해당 세션 S3만 폐기
  A-->>D1: 로그아웃 완료, 기기 1은 토큰 삭제
  D1->>MW: 만료 전 액세스 토큰(sid S3)으로 요청
  MW->>MW: 서명, 고정 알고리즘, 만료 확인 통과
  MW->>DB: sid S3 세션 확인
  MW-->>D1: 401 즉시 거부 (FR-01의 5번)
  D2->>MW: 요청 (sid S2)
  MW->>DB: sid S2 세션 확인
  MW-->>D2: 통과, 로그인 유지 (FR-01의 8번)
```

- 세션 확인은 authenticate 한 곳에서만 한다(PR-10, PR-36). 로그아웃 라우트도 authenticate를 거치지 않고 본문의 리프레시 토큰으로 세션을 식별한다(Q-15).

### 5.3 일정 목록 조회: 필터, 공유 범위 한정, 정렬

근거: FR-07, FR-08, FR-19의 2번, 4번, VR-01~VR-08, ST-01~ST-04, Q-01, Q-02, Q-09, PR-11, PR-12, PR-26, PR-31, SC-07

```mermaid
sequenceDiagram
  actor U as 사용자
  participant P as ScheduleListPage (WF-02)
  participant R as schedule.routes + validator
  participant S as schedule.service
  participant CK as common/clock
  participant SH as share.repository
  participant SR as schedule.repository
  participant RR as recurrence.rules
  participant ST as status.rules
  U->>P: 사용자, 카테고리, 상태, 기간, 정렬 선택
  P->>R: 목록 조회
  R->>R: 형식 검증, 정렬 기준은 허용 목록 (PR-31)
  R->>S: 목록 조회 (인증 사용자 id, 검증된 조건)
  S->>CK: 오늘 (APP_TIMEZONE 기준, P-02)
  S->>SH: 조회 가능 범위 (자신의 카테고리와 공유 중인 공유의 승인 카테고리)
  S->>S: 선택한 사용자, 카테고리와 범위의 교집합 (범위 밖 id는 조용히 제외)
  alt 교집합이 비어 있음
    S-->>R: 빈 결과 (FR-07의 3번)
  else 교집합 있음
    S->>SR: 교집합 카테고리의 일정과 회차 완료 기록 조회 (SQL은 범위와 카테고리로 축소)
    loop 일정마다
      S->>RR: 기간과 겹치는지 판정 (반복은 겹치는 회차가 하나라도 있는지, VR-06, VR-07)
      S->>ST: 상태 판정 (오늘을 인자로, ST-01~ST-04, Q-01, Q-02)
    end
    S->>S: 상태는 OR, 기간과는 AND (VR-04)
    S->>S: 정렬 (시작일시 오름차순 기본, 종료일시 선택, Q-09)
    S-->>R: 반복 일정은 한 건, 항목마다 isOwn 포함
  end
  R-->>P: JSON 응답
  P->>U: 표시 (색상 구분, 반복 행의 완료 체크 비활성은 화면, PR-16)
```

### 5.4 캘린더 조회와 반복 일정 회차 계산

근거: FR-09, FR-10, FR-11, FR-19의 1번, 3번, 5번, BR-08, BR-09, VR-09~VR-12, Q-04, Q-14, PR-12, PR-16, SC-08, SC-11

```mermaid
sequenceDiagram
  actor U as 사용자
  participant P as CalendarPage (WF-03)
  participant S as schedule.service
  participant SH as share.repository
  participant SR as schedule.repository
  participant RR as recurrence.rules
  participant SC as schedule.rules
  U->>P: 월, 주, 일 뷰 선택과 이동, 체크박스 선택
  P->>S: 캘린더 조회 (보기 범위, 선택 사용자, 카테고리)
  S->>SH: 조회 가능 범위
  S->>S: 선택과 범위의 교집합 (5.3절과 같은 기준, FR-09의 2번)
  S->>SR: 보기 범위와 겹칠 수 있는 일정 조회
  loop 일정마다
    S->>RR: 보기 범위 안의 회차 전개 (첫 회차 길이 유지, 반복 종료일, 없는 날짜는 말일, 반복 없음이면 한 번)
  end
  S-->>P: 회차 단위 항목, isOwn, 카테고리 이름, 회차 완료 여부
  P->>P: 뷰 배치, 색상 구분, 자신의 일정에 카테고리 첫 글자 (VR-09, VR-11, VR-12)
  P->>U: 표시 (뷰 전환 시 체크박스 유지, FR-10의 1번)
  opt 회차 완료 (Q-02, Q-14)
    U->>P: 회차 선택 후 WF-04에서 완료 체크
    P->>S: 회차 완료 지정 또는 해제
    S->>SC: 대상 일정 조회 후 수정 권한 판정 (BR-04, 소유자가 아니면 403, FR-06의 3번)
    S->>SR: 해당 회차의 완료 기록만 저장 (FR-19의 3번)
    S-->>P: 완료 반영
  end
```

### 5.5 반복 일정 변경(수정, 삭제, 드래그): 확인 후 전체 적용

근거: FR-18의 2번, 3번, FR-12, FR-05의 1번, BR-04, BR-06, BR-07, Q-03, PR-13, PR-16, SC-09, SC-10, WF-09

```mermaid
sequenceDiagram
  actor U as 사용자
  participant P as CalendarPage 또는 ScheduleFormPage
  participant DLG as RecurrenceConfirmDialog (WF-09)
  participant S as schedule.service
  participant SC as schedule.rules
  participant SR as schedule.repository
  participant DB as PostgreSQL 17
  U->>P: 회차 드래그, 수정 저장, 삭제 중 하나
  P->>DLG: 반복 전체 적용 확인 열기
  alt 취소
    DLG-->>P: 아무것도 바뀌지 않음, 드래그는 원래 위치 (SC-10 제안)
  else 확인
    DLG-->>P: 확인
    P->>P: 드래그면 놓은 위치에 낙관적 표시
    P->>S: 반복 일정 변경 (드래그는 옮긴 회차와 놓은 지점)
    S->>DB: 트랜잭션 시작
    S->>SR: 대상 일정 조회 (조회 범위 안)
    S->>SC: 조회되면 수정 권한 판정 (BR-04), 이동량 계산 또는 수정값 검증 (BR-06, BR-07, FR-18의 2번)
    alt 없음 또는 범위 밖
      S-->>P: 404 (롤백)
    else 소유자 아님 (공유된 일정)
      S-->>P: 403 (롤백, FR-05의 3번, FR-12의 3번)
    else 규칙 위반
      S-->>P: 400 (롤백)
    else 통과
      S->>SR: 반복 전체에 저장 (드래그는 모든 회차가 같은 간격 이동)
      S->>DB: 커밋
      S-->>P: 변경 결과
    end
    P->>U: 성공이면 다시 조회, 실패면 원래 위치로 되돌리고 오류 표시 (FR-12의 4번)
  end
```

- 확인 대화상자는 프론트엔드 책임이며(PR-16), "이 회차만"은 Q-03에 따라 두지 않는다. 반복이 아닌 일정은 확인 없이 같은 서버 흐름을 탄다(FR-12의 1~2번).

### 5.6 공유 요청 → 승인 → 공유된 일정 조회

#### 5.6.1 공유 요청과 철회

근거: FR-13, BR-10, SH-02, SH-03, Q-05, Q-06, Q-10, Q-13, PR-09, PR-10, SC-12, WF-06

```mermaid
sequenceDiagram
  actor A as 요청자 A (WF-06)
  participant S as share.service
  participant UR as user.repository
  participant SH as share.repository
  participant RU as share.rules
  A->>S: 공유 요청 (상대 이메일, 이유)
  S->>RU: 이유 메시지 판정 (BR-10)
  S->>UR: 이메일 정확 일치 조회 (부분 검색 없음, Q-10)
  S->>SH: A와 B 사이의 대기 요청, 공유 중인 공유 조회
  S->>RU: 요청 가능 판정 (Q-05, Q-06)
  alt 이유가 비어 있음 또는 200자 초과
    S-->>A: 400 거부 (FR-13의 2번)
  else 없는 이메일 (채택 시 자기 자신 포함, PRD 제안)
    S-->>A: 거부 (FR-13의 3번)
  else 대기 요청 있음
    S-->>A: 409 거부 (FR-13의 4번)
  else 이미 공유받는 중
    S-->>A: 거부 (FR-13의 4번)
  else 가능 (거절, 철회, 종료 이력은 무관)
    S->>SH: 요청 저장 (pending), 동시 요청은 DB 유일성 제약으로도 막음
    S-->>A: 요청 완료, B의 받은 요청에 나타남
  end
  opt 철회 (FR-13의 6번, Q-13)
    A->>S: 요청 철회
    S->>SH: 요청 조회
    S->>RU: 요청자 본인인지, pending에서 withdrawn 전이가 허용되는지
    S->>SH: withdrawn 저장
    S-->>A: 철회 완료, 다시 요청 가능
  end
```

#### 5.6.2 승인(카테고리 선택)과 공유된 일정 조회

근거: FR-14, FR-15, BR-11, BR-12, Q-05, Q-07, PR-10, PR-11, PR-13, SC-13, SC-14, WF-07

```mermaid
sequenceDiagram
  actor B as 소유자 B (WF-07)
  actor A as 요청자 A
  participant S as share.service
  participant RU as share.rules
  participant SH as share.repository
  participant CR as category.repository
  participant SS as schedule.service
  participant DB as PostgreSQL 17
  B->>S: 받은 요청 목록 조회
  S-->>B: 대기 요청별 요청자와 이유
  B->>B: 승인 선택, 카테고리 선택 패널과 Q-07 안내 표시
  B->>S: 승인 (선택한 카테고리)
  S->>DB: 트랜잭션 시작
  S->>SH: 요청 조회
  S->>RU: 요청을 받은 소유자인지, pending에서 approved 전이가 허용되는지
  S->>CR: 선택 카테고리가 B의 것인지 확인
  S->>RU: 카테고리 하나 이상 판정 (BR-11)
  alt 당사자 아님
    S-->>B: 거부 (롤백, FR-14의 4번)
  else 이미 처리됨 (승인, 거절, 철회)
    S-->>B: 409 거부 (롤백, FR-14의 4번)
  else 선택 없음
    S-->>B: 400 거부 (롤백, FR-14의 1번)
  else 통과
    S->>SH: 요청 approved, 공유 active 생성, 공유 카테고리 저장
    S->>DB: 커밋 (PR-13)
    S-->>B: 공유 시작
  end
  opt 거절 (FR-14의 3번)
    B->>S: 거절
    S->>SH: pending에서 rejected 저장, A는 보낸 요청에서 거절 확인
  end
  A->>SS: 목록 또는 캘린더 조회 (5.3절, 5.4절)
  SS->>SH: A의 조회 가능 범위
  SH-->>SS: A의 카테고리와 B의 승인 카테고리만
  SS-->>A: 승인 카테고리의 원본 일정만, isOwn false (FR-15의 1~3번)
  Note over SS,SH: 승인되지 않은 카테고리의 이름과 일정은 응답에 없다. B의 범위에 A의 일정은 없다 (FR-15의 4번)
```

### 5.7 공유 취소·중단과 공유 카테고리 변경

근거: FR-16, FR-17, BR-13, SH-01, SH-02, Q-06, Q-11, PR-10, PR-13, SC-15, SC-16, WF-08

```mermaid
sequenceDiagram
  actor A as 요청자 A
  actor B as 소유자 B
  participant S as share.service
  participant RU as share.rules
  participant SH as share.repository
  participant DB as PostgreSQL 17
  Note over A,DB: 취소(요청자) 또는 중단(소유자), 공유 전체 단위 (Q-11)
  A->>S: 공유 취소 (B는 공유 중단)
  S->>SH: 공유 조회
  S->>RU: 당사자 판정과 active에서 ended 전이 허용 여부
  alt 당사자 아님
    S-->>A: 거부 (FR-16의 4번)
  else 허용
    S->>SH: 공유 ended 저장
    S-->>A: 종료 완료
    Note over S,SH: 다음 조회부터 공유 범위에서 빠지고 소유자의 일정은 그대로 (SH-01). 되살릴 수 없고 새 요청 필요 (SH-02)
  end
  Note over B,DB: 공유 카테고리 변경 (Q-06)
  B->>S: 공유 카테고리 추가 또는 제외
  S->>DB: 트랜잭션 시작
  S->>SH: 공유 조회
  S->>RU: 소유자 판정 (FR-17, PR-10), 변경 후 카테고리 수 판정 (Q-06)
  alt 소유자 아님
    S-->>B: 거부 (롤백)
  else 남는 카테고리 없음
    S-->>B: 400 거부 (롤백), 공유 중단 안내 (FR-17의 2번)
  else 하나 이상
    S->>SH: 공유 카테고리 교체
    S->>DB: 커밋
    S-->>B: 변경 완료, A의 다음 조회부터 반영 (FR-17의 1번)
  end
```

### 5.8 카테고리 삭제: 일정을 '기본'으로 이동, 공유 중인 카테고리 거부

근거: FR-03의 2~5번, BR-02, BR-03, Q-08, Q-12, PR-02, PR-13, PR-14, PR-16, SC-03, WF-05, WF-10

```mermaid
sequenceDiagram
  actor U as 사용자
  participant P as CategoryPage (WF-05)
  participant DLG as CategoryDeleteDialog (WF-10)
  participant S as category.service
  participant RU as category.rules
  participant CR as category.repository
  participant SH as share.repository
  participant SR as schedule.repository
  participant DB as PostgreSQL 17
  U->>P: 카테고리 삭제 선택 ('기본'에는 버튼 없음)
  P->>P: 공유 정보로 사전 판단 (api/shares, 편의 기능)
  alt 대상 카테고리가 공유 중
    P->>DLG: 안내 B, 삭제 요청을 보내지 않음 (Q-12)
  else '기본'이 공유 중
    P->>DLG: 경고 A (이동한 일정이 노출됨)
    DLG-->>P: 취소면 아무것도 바뀌지 않음 (FR-03의 4번), 계속이면 삭제 요청
  end
  P->>S: 카테고리 삭제 요청 (안내 B, 취소가 아닌 경우)
  S->>DB: 트랜잭션 시작
  S->>CR: 카테고리 조회
  S->>SH: 공유 중인 공유에 포함되는지, 그 공유의 마지막 카테고리인지 (PR-14)
  S->>RU: 소유자, '기본' 여부, 삭제 가능 판정 (BR-02, Q-08, Q-12)
  alt 소유자 아님 또는 '기본'
    S-->>P: 거부 (롤백, FR-03, FR-03의 3번)
  else 공유 중
    S-->>P: 거부 (롤백), 공유에서 제외 안내, 마지막이면 공유 중단 안내 (FR-03의 5번)
  else 삭제 가능
    S->>SR: 속한 일정을 '기본'으로 이동 (Q-08)
    S->>CR: 카테고리 삭제
    S->>DB: 커밋 (PR-13)
    S-->>P: 삭제 완료, 일정 수 유지 (FR-03의 2번)
  end
```

- 서버는 화면의 사전 판단과 무관하게 다시 판정한다(PR-02). '기본' 공유 경고는 화면 확인이고 서버 거부 조건이 아니다(FR-03의 4번, PR-16).

### 5.9 권한 검사 두 단계와 거부 응답

근거: PR-10, PR-11, PR-32, PR-33, PR-37, NFR-03, NFR-07, SC-17, FR-01의 3번, 5번, 7번, FR-05의 3번, 4번, FR-15의 1번

```mermaid
sequenceDiagram
  participant C as 클라이언트 (브라우저 또는 직접 요청)
  participant RL as request-logger
  participant CO as cors
  participant MW as authenticate
  participant R as routes + validator
  participant S as service
  participant RU as rules
  participant RP as repository
  participant EH as error-handler
  C->>RL: 요청 (app.js가 먼저 nosniff 헤더를 붙임, 이후 JSON 본문은 100kb 상한, 본문 오류는 400)
  RL->>CO: 전달 (요청 id 부여, X-Request-Id 응답 헤더)
  alt Origin 헤더가 있고 허용 목록에 없음
    CO->>EH: 허용되지 않은 출처
    EH-->>C: 403, CORS 허용 헤더 없음 (SC-17의 11번)
  else Origin 없음 또는 허용 출처
    CO->>MW: 전달 (허용 출처면 CORS 헤더 부여, 자격 증명 불허)
    alt 토큰 없음, 위조, 만료, 고정 알고리즘 불일치
      MW->>EH: 미인증
      EH-->>C: 401 (FR-01의 3번, 7번, SC-17의 1번, 9번)
    else 서명과 만료 통과
      MW->>RP: sid 세션 유효 확인
      alt 폐기된 세션
        MW->>EH: 미인증
        EH-->>C: 401 (FR-01의 5번)
      else 1단계 통과
        MW->>R: 인증 사용자 id 첨부
        R->>R: 형식 검증, 정의하지 않은 필드 제거
        alt 형식 위반
          R->>EH: 400
        else 통과
          R->>S: 인증 사용자 id와 검증된 입력 (본문의 소유자 id는 쓰지 않음)
          S->>RP: 대상 조회 (공유 범위 한정, PR-11)
          alt 없음 또는 조회 범위 밖
            S->>EH: 404, 존재를 드러내지 않음 (FR-05의 4번, SC-17의 3번)
          else 범위 안
            S->>RU: 2단계 리소스 권한 판정
            alt 변경 권한 없음
              S->>EH: 403 (FR-05의 3번, SC-17의 2번, 4번, 5번)
            else 권한 있음
              S->>RU: 규칙 판정, 위반이면 400 또는 409와 롤백
              S-->>C: 정상 응답
            end
          end
        end
        EH-->>C: 공통 오류 형식 (PR-32), 500은 내부 정보 없음
      end
    end
  end
  Note over RL,EH: 401, 403, 404는 warn 로그, 토큰과 개인정보는 남기지 않음 (PR-33)
```

- 승인되지 않은 카테고리를 선택한 조회는 오류 없이 범위 밖 id가 결과에서 빠진다(PR-11, FR-15의 1번, SC-17의 7번). SC-17의 6번, 8번(제3자의 승인·거절, 취소·중단)도 같은 2단계 판정을 거치며, 403과 404의 구분은 PR-32의 "조회 범위" 정의를 따른다.

## 6. 공유 요청의 상태 전이

```mermaid
stateDiagram-v2
  state "요청 대기 (pending)" as Pending
  state "요청 거절 (rejected)" as Rejected
  state "요청 철회 (withdrawn)" as Withdrawn
  state "공유 중 (요청 approved, 공유 active)" as Active
  state "공유 종료 (ended)" as Ended
  [*] --> Pending : 요청자가 요청 (FR-13)
  Pending --> Active : 소유자가 카테고리 선택 후 승인 approve (BR-11)
  Pending --> Rejected : 소유자가 거절 reject (Q-05)
  Pending --> Withdrawn : 요청자가 철회 withdraw (Q-13)
  Active --> Active : 소유자가 공유 카테고리 추가, 제외 (Q-06)
  Active --> Ended : 요청자가 취소 cancel
  Active --> Ended : 소유자가 중단 stop
  Rejected --> [*]
  Withdrawn --> [*]
  Ended --> [*]
  note right of Pending
    같은 요청자와 소유자 사이 대기 요청은 하나 (Q-05)
    공유 중이면 새 요청 불가 (Q-06)
  end note
  note right of Ended
    되살릴 수 없고 새 요청으로 다시 시작 (SH-02)
    거절, 철회 뒤에도 재요청 가능 (Q-05, Q-13)
  end note
```

- 도메인 정의서 6절의 상태도를 PR-17의 상태 값으로 표기했다. 승인 시 요청은 `approved`, 생성된 공유는 `active`가 되며 한 트랜잭션이다(PR-13). 전이표 밖의 변경은 `share.rules`가 거부한다(구조 원칙 2.2절). 카테고리 변경은 상태를 바꾸지 않고, 마지막 카테고리는 제외할 수 없다(FR-17의 2번).

## 7. 문서 추적표

### 7.1 다이어그램과 근거

| 다이어그램 | 근거 문서와 규칙 |
|---|---|
| 1.1 시스템 컨텍스트 | PRD NFR-02, NFR-04~NFR-07, 2절(모바일 앱 제외), P-03. 구조 원칙 PR-04, PR-35~PR-37 |
| 1.2 개발 환경과 환경 변수 | PRD NFR-06, P-02. 구조 원칙 PR-28(기본값 표), PR-29, PR-36, PR-37, 6.3절 |
| 2.1 레이어와 의존 방향 | 구조 원칙 2.1절, PR-08~PR-10, PR-13, PR-26, PR-31, PR-32, 6.2절 |
| 2.2 모듈 간 의존 | 구조 원칙 2.2절, PR-11, PR-14, PR-35, PR-36, 6.2절, 6.4절. 도메인 BR-03, BR-11, Q-08, Q-10, Q-12 |
| 2.3 라우터 조립과 인증 적용 | 구조 원칙 PR-10, PR-35, 6.2절. `backend/src/app.js`, `backend/swagger.yaml` |
| 3 프론트엔드 구조 | 구조 원칙 2.3절, PR-12, PR-15, PR-16, PR-36, 6.3절, 6.4절. 와이어프레임 WF-01~WF-10 |
| 4 데이터 모델 개념도 | 도메인 정의서 3절, BR-09, Q-02. PRD NFR-06. 구조 원칙 PR-17, PR-34, PR-36 |
| 5.1 로그인과 갱신 | PRD FR-01. 시나리오 SC-02. 와이어프레임 WF-01. 구조 원칙 PR-30, PR-36 |
| 5.2 회전, 재사용, 로그아웃 | PRD FR-01, NFR-06. 시나리오 SC-02, SC-17. 구조 원칙 PR-10, PR-36 |
| 5.3 일정 목록 조회 | PRD FR-07, FR-08, FR-19. 도메인 VR-01~VR-08, ST-01~ST-04, Q-01, Q-02, Q-09. 시나리오 SC-07. 구조 원칙 PR-11, PR-12, PR-26, PR-31 |
| 5.4 캘린더와 회차 | PRD FR-09~FR-11, FR-19. 도메인 BR-08, BR-09, VR-09~VR-12, Q-04, Q-14. 시나리오 SC-08, SC-11. 구조 원칙 PR-12, PR-16 |
| 5.5 반복 일정 변경 | PRD FR-05, FR-12, FR-18. 도메인 BR-04, BR-06, BR-07, Q-03. 시나리오 SC-09, SC-10. 와이어프레임 WF-09. 구조 원칙 PR-13, PR-16 |
| 5.6 공유 요청, 승인, 조회 | PRD FR-13~FR-15. 도메인 BR-10~BR-12, SH-02, SH-03, Q-05~Q-07, Q-10, Q-13. 시나리오 SC-12~SC-14. 와이어프레임 WF-06, WF-07. 구조 원칙 PR-09~PR-11, PR-13 |
| 5.7 취소·중단, 카테고리 변경 | PRD FR-16, FR-17. 도메인 BR-13, SH-01, SH-02, Q-06, Q-11. 시나리오 SC-15, SC-16. 와이어프레임 WF-08. 구조 원칙 PR-10, PR-13 |
| 5.8 카테고리 삭제 | PRD FR-03. 도메인 BR-02, BR-03, Q-08, Q-12. 시나리오 SC-03. 와이어프레임 WF-05, WF-10. 구조 원칙 PR-02, PR-13, PR-14, PR-16 |
| 5.9 권한 검사와 거부 응답 | PRD NFR-03, NFR-07, FR-01, FR-05, FR-15. 시나리오 SC-17. 구조 원칙 PR-10, PR-11, PR-32, PR-33, PR-37 |
| 6 공유 요청 상태 전이 | 도메인 정의서 6절, SH-01~SH-03, Q-05, Q-06, Q-11, Q-13. PRD FR-13~FR-17. 구조 원칙 PR-13, PR-17 |

### 7.2 변경 이력

| 버전 | 날짜 | 변경 내용 |
|---|---|---|
| 0.5 | 2026-12-18 | 구현 반영(코드가 진실): 1.2절 개발 환경에 테스트 러너·Swagger UI·환경 변수(`JWT_SECRET`, DB URL, `NODE_ENV`) 추가, 2.1절 rules 의존 오류 수정(rules는 common도 import하지 않음)과 미들웨어 순서 확정, 2.2절 점선 의존을 실제 import에 맞춰 실선으로 확정, 2.3절 라우터 조립 표 추가, 3절 프론트엔드 구조를 `AppShell`, `AuthContext`, 실제 api·components·utils 구성으로 교체하고 `ScheduleFormPage`의 api 직접 호출 차이를 기록, 4절에 회차 완료 기록 반영, 5.1·5.9절에 Web Locks, 응답 헤더 반영. 구조 원칙 v0.13 기준 |
| 0.4 | 2026-12-17 | 구현 반영: 헬스 체크가 DB와 외부 API를 항목별로 확인하고 지연 시간을 돌려주도록 PR-35 갱신(구조 원칙 v0.12). 나머지 구조는 그대로 |
| 0.3 | 2026-12-16 | P-03 기록 반영(배포 대상 Vercel, Docker 미사용): 다이어그램은 호스팅 미정 표기를 유지한다. PRD v0.13 기준 |
| 0.2 | 2026-12-16 | A-01 해소(Q-15): 갱신과 로그아웃을 인증 제외로 확정, 기준 문서 버전 갱신 |
| 0.1 | 2026-12-16 | 최초 초안 작성 (도메인 정의서 v0.4, PRD v0.11, 사용자 시나리오 v0.8, 와이어프레임 v0.6, 구조 설계 원칙 v0.9 기준) |

### 7.3 작성 중 발견한 기준 문서의 공백

| 번호 | 공백 | 이 문서의 표시 |
|---|---|---|
| A-01 | PR-10의 인증 예외(가입, 로그인, 헬스 체크)에 토큰 갱신이 없다. 갱신은 만료된 액세스 토큰으로 오므로 예외여야 FR-01의 6번이 성립한다. 로그아웃의 적용 여부도 없다 | 5.1절에서 갱신은 authenticate 없이 그림 |
| A-02 | authenticate의 `sid` 세션 DB 확인(PR-36)이 어느 파일을 거치는지, 미들웨어에서 저장소로 가는 의존이 PR-08, PR-14에 없다 | 2.2절 점선 (제안) |
| A-03 | 갱신 실패 시 WF-01 이동(FR-01의 7번)을 React를 모르는 api 계층(PR-15)이 앱 셸에 알리는 방식이 없다 | 3절 점선 (제안) |
| A-04 | 가입 시 '기본' 생성, 삭제 시 일정 이동, 미지정 시 '기본' 적용, 승인 카테고리 소유 확인에 쓰는 저장소가 정해지지 않았다 | 2.2절 점선 (제안) |
| A-05 | 구조 원칙 2.1절의 의존 그림에 cors, request-logger(6.2절)의 위치와 미들웨어 실행 순서가 없다 | 2.1절, 5.9절 순서 (제안) |
| A-06 | 도메인 정의서 6절의 "요청 거절 (가정)"이 Q-05 확정 뒤에도 남아 있다. 회차별 완료 기록(Q-02)은 3절 엔티티에 없다 | 6절, 4절 주석 |
| A-07 | 로그인 실패, 없는 이메일, 이미 공유받는 상대에게 요청, 공유 중인 카테고리 삭제, 제3자 요청의 HTTP 상태가 PR-32에 명시되지 않았다 | 상태 코드 없이 "거부" |

**구현 확인(2026-12-18)**: A-02(authenticate가 auth 모듈의 `token.service`, `session.repository`를 호출), A-03(`setAuthFailureHandler` 콜백), A-04(서비스가 다른 모듈의 저장소를 호출), A-05(app.js의 미들웨어 순서)는 이 문서가 제안한 방식 그대로 구현되어 있다. 구조 원칙 v0.13의 2.1절과 PR-14에 반영했다. A-06, A-07은 이 문서가 다루는 범위가 아니며 도메인 정의서·구조 원칙의 결정을 따른다. A-01은 Q-15로 해소되었다.
