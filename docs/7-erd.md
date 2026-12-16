# TCalendar ERD (초안)

> **버전 0.3** (작성일: 2026-12-16, 승인 전). 변경 이력은 6.2절에 기록한다.
> **기준 문서**: [도메인 정의서](./1-domain-definition.md) v0.5, [PRD](./2-prd.md) v0.13, [사용자 시나리오](./3-user-scenario.md) v0.10, [와이어프레임](./4-wireframes.md) v0.8, [구조 설계 원칙](./5-project-principle.md) v0.11. 내용이 다르면 이 순서대로 따른다.
> PRD와 구조 원칙은 DB 스키마를 범위 밖으로 두었으나, 이 문서는 사용자가 별도로 요청한 DB 설계 문서이며 PR-19의 "별도 DB 설계 문서"에 해당한다. DDL(CREATE TABLE)이 아니라 논리·물리 ERD이며, 실제 DDL은 마이그레이션 파일로만 만든다(PR-34).
> 확정된 기술은 PostgreSQL 17뿐이다(NFR-02). ORM, 마이그레이션 도구, 확장 기능은 쓰지 않는다.
> 규칙은 번호(FR, BR, ST, SH, VR, Q, SC, WF, PR, NFR, P)로만 참조한다. "FR-03의 3번"은 PRD 인수 기준이다. Q-01~Q-20과 P-02는 확정, P-01과 P-03은 미결정이다.

**표기 범례**

- **(제안)**: 기준 문서에 없어 이 문서가 제안하는 결정이며 확정이 아니다. ID 방식, 타입, 길이 상한, 인덱스 구성, 트리거는 모두 (제안)이다.
- 키: `PK` 기본 키, `FK` 외래 키, `UK` 유일 키(부분 유일 인덱스 포함). 제약·인덱스 이름은 PR-19 형식을 따른다.
- 카디널리티(mermaid): `||` 정확히 하나, `o|` 0 또는 하나, `|{` 하나 이상, `o{` 0 이상.
- NULL 열: `N` 불허(NOT NULL), `Y` 허용.

## 1. 엔티티 목록

| 테이블 | 설명 | 근거 |
|---|---|---|
| `users` | 사용자. 로그인 식별자(이메일)와 비밀번호 해시 | 도메인 2절 사용자, BR-01, FR-01, Q-10, NFR-04 |
| `categories` | 사용자별 카테고리. '기본' 여부 표시 | 도메인 2절 카테고리·기본 카테고리, BR-02, BR-03, FR-02, FR-03, Q-08 |
| `schedules` | 일정. 반복 일정도 한 행 | 도메인 2절 일정·반복 일정, BR-04~BR-09, FR-04~FR-06, FR-18 |
| `occurrence_completions` | 반복 일정의 회차별 완료 기록 | 도메인 2절 회차, ST-04, Q-02, Q-14, FR-19 |
| `share_requests` | 공유 요청. 상태 `pending`, `approved`, `rejected`, `withdrawn` | 도메인 2절 공유 요청, BR-10, 6절 상태도, Q-05, Q-13, FR-13, FR-14 |
| `shares` | 공유. 상태 `active`, `ended` | 도메인 2절 공유, BR-11~BR-13, SH-01, SH-02, Q-06, Q-11, FR-16 |
| `shared_categories` | 공유 대상 카테고리(공유와 카테고리의 다대다) | 도메인 3절 "공유 대상", BR-11, Q-06, Q-12, FR-17 |
| `sessions` | 인증 세션. 액세스 토큰의 `sid`가 가리킴 | NFR-06, PR-36, FR-01의 5번, 8번 |
| `refresh_tokens` (제안) | 세션별 리프레시 토큰 해시 이력 | NFR-06, PR-36, FR-01의 9번 |

- `refresh_tokens`를 따로 두는 이유: 세션 행에 현재 토큰 해시만 두면, 두 번 이상 전에 교체된 토큰이 다시 왔을 때 "교체된 토큰"인지 "모르는 토큰"인지 구분할 수 없어 FR-01의 9번(세션 폐기)을 지킬 수 없다. 대안은 4절 D-10.
- PR-17 대응표에 세션과 리프레시 토큰 용어가 없다. `sessions`는 6.2절의 `session.repository`에서, `refresh_tokens`는 PR-36의 용어에서 이름을 따왔다(제안).

## 2. ERD

### 2.1 전체 관계도

```mermaid
erDiagram
    users ||--|{ categories : "소유"
    users ||--o{ schedules : "소유"
    categories ||--o{ schedules : "분류"
    schedules ||--o{ occurrence_completions : "회차 완료"
    users ||--o{ share_requests : "보냄(requester)"
    users ||--o{ share_requests : "받음(owner)"
    share_requests ||--o| shares : "승인 시 생성"
    shares ||--o{ shared_categories : "공유 대상"
    categories ||--o{ shared_categories : "공유됨"
    users ||--o{ sessions : "로그인"
    sessions ||--|{ refresh_tokens : "발급"
```

- 도메인 3절의 `공유 }o--|{ 카테고리`는 `shared_categories`로 풀었다. 공유 중(`active`)인 공유는 카테고리가 하나 이상이고(BR-11, Q-06), 종료(`ended`)된 공유의 행은 지운다(4절 D-6). 그래서 물리 관계는 `||--o{`로 그렸다.
- `shares`의 요청자·소유자는 `share_requests`를 거쳐 `users`와 이어지므로 `users`와의 직접 관계선은 생략했다.

### 2.2 인증·카테고리·일정 영역

```mermaid
erDiagram
    users {
        bigint id PK
        text email UK "로그인 식별자"
        text password_hash "느린 단방향 해시"
        timestamptz created_at
        timestamptz updated_at
    }
    sessions {
        uuid id PK "JWT sid"
        bigint user_id FK
        timestamptz created_at
        timestamptz revoked_at "NULL이면 유효"
    }
    refresh_tokens {
        bigint id PK
        uuid session_id FK
        bytea token_hash UK "원문 저장 안 함"
        timestamptz expires_at
        timestamptz replaced_at "NULL이면 현재 토큰"
        timestamptz created_at
    }
    categories {
        bigint id PK
        bigint owner_id FK
        text name "owner_id와 UK"
        boolean is_default "owner당 하나"
        timestamptz created_at
        timestamptz updated_at
    }
    schedules {
        bigint id PK
        bigint owner_id FK
        bigint category_id FK
        text title
        date start_date
        date end_date
        time start_time "NULL이면 종일"
        time end_time "NULL이면 종일"
        text recurrence "none yearly monthly weekly daily"
        date recurrence_end_date "NULL이면 무기한"
        boolean is_completed "비반복 일정만"
        timestamptz created_at
        timestamptz updated_at
    }
    occurrence_completions {
        bigint id PK
        bigint schedule_id FK
        date occurrence_start_date "schedule_id와 UK"
        timestamptz created_at
    }
    users ||--o{ sessions : "로그인"
    sessions ||--|{ refresh_tokens : "발급"
    users ||--|{ categories : "소유"
    users ||--o{ schedules : "소유"
    categories ||--o{ schedules : "분류"
    schedules ||--o{ occurrence_completions : "회차 완료"
```

### 2.3 공유 영역

```mermaid
erDiagram
    users {
        bigint id PK
        text email UK
    }
    categories {
        bigint id PK
        bigint owner_id FK
        text name
    }
    share_requests {
        bigint id PK
        bigint requester_id FK
        bigint owner_id FK
        text reason "1~200자"
        text status "pending approved rejected withdrawn"
        timestamptz created_at
        timestamptz updated_at
    }
    shares {
        bigint id PK
        bigint share_request_id FK, UK
        bigint requester_id FK
        bigint owner_id FK
        text status "active ended"
        timestamptz created_at
        timestamptz ended_at "NULL이면 공유 중"
    }
    shared_categories {
        bigint id PK
        bigint share_id FK
        bigint category_id FK
        bigint owner_id FK "공유와 카테고리의 소유자 일치"
        timestamptz created_at
    }
    users ||--o{ share_requests : "보냄(requester)"
    users ||--o{ share_requests : "받음(owner)"
    share_requests ||--o| shares : "승인 시 생성"
    shares ||--o{ shared_categories : "공유 대상"
    categories ||--o{ shared_categories : "공유됨"
```

## 3. 테이블별 상세

**공통 (제안)**

- ID는 `bigint GENERATED ALWAYS AS IDENTITY`다. 예외로 `sessions.id`는 액세스 토큰에 담기므로 추측하기 어려운 `uuid DEFAULT gen_random_uuid()`(PostgreSQL 13부터 내장 함수, 확장 불필요)로 한다.
- 열거 값은 PostgreSQL ENUM 타입이 아니라 `text` + CHECK로 저장한다(PR-19, PR-34).
- 문자열은 `text` + 길이 CHECK로 상한을 둔다. BR-10의 200자 외의 상한 값(제목 100자, 카테고리 이름 30자)은 (제안)이다(PR-31). 길이는 `char_length`(문자 수)로 잰다.
- `created_at`, `updated_at`은 `timestamptz NOT NULL DEFAULT now()`다. 기록 시각은 시점이므로 시간대 값을 쓰며, 일정의 일자·시간(PR-20)과는 다르다. `updated_at`은 저장소가 UPDATE 때 함께 바꾼다(트리거 미사용).
- 사용자 탈퇴 기능이 문서에 없으므로 `users`를 참조하는 FK는 기본 동작(NO ACTION)으로 두어 사용자 행 삭제를 막는다. 예외는 `sessions`다.

### 3.1 users

| 컬럼 | 타입 | NULL | 기본값 | 설명 | 근거 |
|---|---|---|---|---|---|
| `id` | bigint | N | identity | 사용자 id. JWT `sub` | PR-36 |
| `email` | text | N | | 로그인 식별자. 정확 일치로만 조회 | Q-10, FR-01의 1~2번, FR-13의 1번 |
| `password_hash` | text | N | | 느린 단방향 해시 문자열(제안: bcrypt 또는 argon2, PR-30). 원문은 저장하지 않음 | NFR-04, PR-30 |
| `created_at` | timestamptz | N | now() | 가입 시각. 성공 지표 집계에 사용 | PRD 1절 |
| `updated_at` | timestamptz | N | now() | 수정 시각 | PR-19 |

| 종류 | 이름 | 정의 | 근거 |
|---|---|---|---|
| PK | `pk_users` | (`id`) | PR-19 |
| UNIQUE | `uq_users_email` | (`email`) | FR-01의 2번, Q-10 |

- 도메인 3절의 "표시 이름 (가정)"은 FR, 시나리오(SC-01), 화면(WF-01)에 입력 항목이 없어 넣지 않았다(제안). 필요해지면 NULL 허용 컬럼으로 추가한다.
- 이메일은 앞뒤 공백을 제거하고 소문자로 바꿔 저장하고 조회한다(Q-18). 정규화하지 않으면 `uq_users_email`이 대소문자만 다른 중복을 막지 못한다.

### 3.2 categories

| 컬럼 | 타입 | NULL | 기본값 | 설명 | 근거 |
|---|---|---|---|---|---|
| `id` | bigint | N | identity | 카테고리 id | PR-19 |
| `owner_id` | bigint | N | | 소유자 → `users.id` | BR-02, PR-17 |
| `name` | text | N | | 이름. 1~30자(제안) | BR-02, FR-02의 2번, PR-31 |
| `is_default` | boolean | N | false | '기본' 카테고리 여부 | BR-03, PR-17 `isDefault` |
| `created_at` | timestamptz | N | now() | | PR-19 |
| `updated_at` | timestamptz | N | now() | | PR-19 |

| 종류 | 이름 | 정의 | 삭제 동작 | 근거 |
|---|---|---|---|---|
| PK | `pk_categories` | (`id`) | | PR-19 |
| FK | `fk_categories_owner_id` | `owner_id` → `users(id)` | NO ACTION | BR-02 |
| UNIQUE | `uq_categories_owner_id_name` | (`owner_id`, `name`) | | BR-02, FR-02의 2번, PR-09 |
| UNIQUE | `uq_categories_id_owner_id` | (`id`, `owner_id`). 복합 FK의 참조 대상 | | 3.3, 3.7 |
| UNIQUE(부분 인덱스) | `uq_categories_owner_id_is_default` | (`owner_id`) WHERE `is_default` | | BR-03 |
| CHECK | `ck_categories_name_length` | `char_length(name) BETWEEN 1 AND 30` (제안) | | PR-31 |
| CHECK | `ck_categories_default_name` | `NOT is_default OR name = '기본'` | | BR-03, FR-03의 3번 |
| 트리거 (제안) | `trg_categories_protect_default` | BEFORE UPDATE OR DELETE: 기존 행의 `is_default`가 참이면 삭제와 `is_default`·`name`·`owner_id` 변경을 거부 | | FR-03의 3번, Q-08 |

**'기본' 카테고리의 DB 표현**

| 보장할 것 | 방법 |
|---|---|
| 가입 시 생성(BR-03, FR-01의 4번) | `auth.service`가 `users` INSERT와 `is_default = true`, `name = '기본'` 행 INSERT를 한 트랜잭션으로 처리(PR-13). DB만으로 "사용자마다 반드시 하나"를 강제하지는 않는다 |
| 사용자당 최대 하나 | `uq_categories_owner_id_is_default` |
| 이름 고정, 수정 불가(FR-03의 3번) | `ck_categories_default_name` + 트리거가 `is_default`를 거짓으로 바꾸는 우회를 막음 |
| 삭제 불가(FR-03의 3번) | 트리거. 트리거를 쓰지 않기로 하면 `category.rules` 판정과 `DELETE ... WHERE is_default = false` 조건으로만 보장한다 |
| 다른 카테고리가 '기본' 이름을 쓰지 못함 | `uq_categories_owner_id_name` (이미 '기본' 행이 있으므로) |

- 트리거 이름 형식은 PR-19에 없어 `trg_<테이블>_<목적>`을 제안한다.

### 3.3 schedules

| 컬럼 | 타입 | NULL | 기본값 | 설명 | 근거 |
|---|---|---|---|---|---|
| `id` | bigint | N | identity | 일정 id | PR-19 |
| `owner_id` | bigint | N | | 소유자 → `users.id` | BR-04, PR-17 |
| `category_id` | bigint | N | | 카테고리. 미지정 요청이면 서비스가 '기본' id를 넣음 | BR-03, FR-04의 2번 |
| `title` | text | N | | 제목. 1~100자(제안) | FR-04의 1번, PR-31 |
| `start_date` | date | N | | 시작일자. 반복 일정은 첫 회차의 시작 | BR-05, BR-08 |
| `end_date` | date | N | | 종료일자 | BR-05, BR-06 |
| `start_time` | time | Y | | 시작시간. NULL이면 종일 | BR-05 |
| `end_time` | time | Y | | 종료시간. NULL이면 종일 | BR-05 |
| `recurrence` | text | N | 'none' | 반복 주기 | BR-08, PR-17 |
| `recurrence_end_date` | date | Y | | 반복 종료일. NULL이면 무기한 | Q-04, FR-18의 4번 |
| `is_completed` | boolean | N | false | 비반복 일정의 완료 여부. 반복 일정은 3.4 | ST-01, ST-03, FR-06의 2번 |
| `created_at` | timestamptz | N | now() | | PR-19 |
| `updated_at` | timestamptz | N | now() | | PR-19 |

| 종류 | 이름 | 정의 | 삭제 동작 | 근거 |
|---|---|---|---|---|
| PK | `pk_schedules` | (`id`) | | PR-19 |
| FK | `fk_schedules_owner_id` | `owner_id` → `users(id)` | NO ACTION | BR-04 |
| FK | `fk_schedules_category_id_owner_id` | (`category_id`, `owner_id`) → `categories(id, owner_id)` | NO ACTION | BR-03, 4절 D-5 |
| CHECK | `ck_schedules_title_length` | `char_length(title) BETWEEN 1 AND 100` (제안) | | PR-31 |
| CHECK | `ck_schedules_time_pair` | `(start_time IS NULL) = (end_time IS NULL)` | | BR-05, FR-04의 3번 |
| CHECK | `ck_schedules_end_not_before_start` | `end_date > start_date OR (end_date = start_date AND (start_time IS NULL OR end_time >= start_time))` | | BR-06, FR-04의 4번 |
| CHECK | `ck_schedules_recurrence` | `recurrence IN ('none', 'yearly', 'monthly', 'weekly', 'daily')` | | BR-08, PR-17, PR-34 |
| CHECK | `ck_schedules_recurrence_end_date` | `recurrence <> 'none' OR recurrence_end_date IS NULL` | | Q-04 |
| CHECK | `ck_schedules_recurrence_end_after_start` | `recurrence_end_date IS NULL OR recurrence_end_date >= start_date` | | Q-17, 4절 D-12 |
| CHECK | `ck_schedules_completed_non_recurring` | `recurrence = 'none' OR NOT is_completed` | | Q-02, 4절 D-2 |

| 인덱스 | 컬럼 | 용도 |
|---|---|---|
| `ix_schedules_category_id_start_date` (제안) | (`category_id`, `start_date`) | 공유 범위 안 카테고리의 기간 조회(FR-07, FR-09), 복합 FK의 카테고리 삭제 검사 |

- `owner_id`는 카테고리에서 유도할 수 있지만, 권한 판정(BR-04)과 집계(PRD 1절)를 단순하게 하려고 둔다. 복합 FK가 "일정의 소유자 = 카테고리의 소유자"를 보장하므로 다른 사용자의 카테고리에 일정을 넣을 수 없다.
- BR-08의 "회차 길이는 주기를 넘지 않음"(FR-18의 2번)은 달과 해의 길이가 달라 CHECK로 표현하지 않고 `recurrence.rules`에서만 판정한다(PR-09).
- `time` 타입은 `24:00`을 받아들이므로, `HH:mm`(00:00~23:59) 형식 검증은 validator가 한다(PR-31).

### 3.4 occurrence_completions

| 컬럼 | 타입 | NULL | 기본값 | 설명 | 근거 |
|---|---|---|---|---|---|
| `id` | bigint | N | identity | 기록 id | PR-19 |
| `schedule_id` | bigint | N | | 반복 일정 → `schedules.id` | Q-02 |
| `occurrence_start_date` | date | N | | 완료한 회차의 시작일자(Q-04의 말일 보정 후 값) | Q-02, Q-04, Q-14 |
| `created_at` | timestamptz | N | now() | 완료 지정 시각 | PR-19 |

| 종류 | 이름 | 정의 | 삭제 동작 | 근거 |
|---|---|---|---|---|
| PK | `pk_occurrence_completions` | (`id`) | | PR-19 |
| FK | `fk_occurrence_completions_schedule_id` | `schedule_id` → `schedules(id)` | CASCADE | 4절 D-8 |
| UNIQUE | `uq_occurrence_completions_schedule_id_occurrence_start_date` | (`schedule_id`, `occurrence_start_date`) | | Q-02, FR-19의 3번 |

- 행이 있으면 그 회차는 완료, 없으면 미완료다. 완료 해제(ST-03)는 행 삭제다.
- "대상 일정이 반복 일정이고 그 날짜가 실제 회차인가"는 테이블 간 조건이라 CHECK로 표현할 수 없어 `recurrence.rules`와 `schedule.service`가 판정한다.

### 3.5 share_requests

| 컬럼 | 타입 | NULL | 기본값 | 설명 | 근거 |
|---|---|---|---|---|---|
| `id` | bigint | N | identity | 요청 id | PR-19 |
| `requester_id` | bigint | N | | 요청자 → `users.id` | 도메인 2절, PR-17 |
| `owner_id` | bigint | N | | 요청을 받는 소유자 → `users.id` | 도메인 2절, PR-17 |
| `reason` | text | N | | 이유 메시지. 1~200자 | BR-10, FR-13의 2번 |
| `status` | text | N | 'pending' | 요청 상태 | 6절 상태도, PR-17 |
| `created_at` | timestamptz | N | now() | 요청 시각 | PR-19 |
| `updated_at` | timestamptz | N | now() | 마지막 상태 변경(승인·거절·철회) 시각 | PR-19 |

| 종류 | 이름 | 정의 | 삭제 동작 | 근거 |
|---|---|---|---|---|
| PK | `pk_share_requests` | (`id`) | | PR-19 |
| FK | `fk_share_requests_requester_id` | `requester_id` → `users(id)` | NO ACTION | |
| FK | `fk_share_requests_owner_id` | `owner_id` → `users(id)` | NO ACTION | |
| UNIQUE | `uq_share_requests_id_requester_id_owner_id` | (`id`, `requester_id`, `owner_id`). 3.6 복합 FK의 참조 대상 | | 3.6 |
| UNIQUE(부분 인덱스) | `uq_share_requests_requester_id_owner_id` | (`requester_id`, `owner_id`) WHERE `status = 'pending'` | | Q-05, FR-13의 4번, PR-09 |
| CHECK | `ck_share_requests_reason_length` | `char_length(reason) BETWEEN 1 AND 200` | | BR-10, FR-13의 2번 |
| CHECK | `ck_share_requests_status` | `status IN ('pending', 'approved', 'rejected', 'withdrawn')` | | 6절 상태도, Q-13, PR-17 |

| 인덱스 | 컬럼 | 용도 |
|---|---|---|
| `ix_share_requests_requester_id` (제안) | (`requester_id`) | 보낸 요청 목록(WF-06, FR-14의 3번) |
| `ix_share_requests_owner_id_status` (제안) | (`owner_id`, `status`) | 받은 대기 요청 목록(WF-07) |

- 상태 전이(`pending`에서만 다른 상태로)는 `share.rules`가 판정하고, 저장소는 `UPDATE ... WHERE id = $1 AND status = 'pending'`으로 바꿔 동시 재처리(FR-14의 4번)를 0행 갱신으로 감지한다.
- 자기 자신에게 보내는 요청의 거부(FR-13의 3번)는 Q-19로 확정되어 `ck_share_requests_not_self`(`requester_id <> owner_id`)를 최초 스키마에 포함한다.
- 공유 중인 상대에게 새 요청 금지(Q-06)는 `shares`와 걸친 조건이라 제약으로 표현할 수 없다. 서비스가 판정하며, 동시 요청에 대비해 두 트랜잭션이 소유자 `users` 행을 `FOR UPDATE`로 잠그는 방식을 제안한다. 잠그지 않아도 `uq_shares_requester_id_owner_id`가 공유 중 공유가 둘 생기는 것은 막는다.
- 거절·철회된 요청은 지우지 않고 남긴다. 요청자가 거절 사실을 확인해야 하고(FR-14의 3번), 철회한 요청을 "철회됨"으로 보여주는 안(WF-06, 제안)도 있기 때문이다. 부분 유일 인덱스가 `pending`만 대상이므로 재요청(Q-05, Q-13)은 막히지 않는다.

### 3.6 shares

| 컬럼 | 타입 | NULL | 기본값 | 설명 | 근거 |
|---|---|---|---|---|---|
| `id` | bigint | N | identity | 공유 id | PR-19 |
| `share_request_id` | bigint | N | | 근거가 된 공유 요청 | 도메인 3절 |
| `requester_id` | bigint | N | | 요청자(요청에서 복사) | Q-06 |
| `owner_id` | bigint | N | | 소유자(요청에서 복사) | Q-06 |
| `status` | text | N | 'active' | 공유 상태 | 6절 상태도, PR-17 |
| `created_at` | timestamptz | N | now() | 승인 시각 | PR-19 |
| `ended_at` | timestamptz | Y | | 취소·중단 시각. NULL이면 공유 중 | BR-13, SH-01 |

| 종류 | 이름 | 정의 | 삭제 동작 | 근거 |
|---|---|---|---|---|
| PK | `pk_shares` | (`id`) | | PR-19 |
| FK | `fk_shares_share_request_id_requester_id_owner_id` | (`share_request_id`, `requester_id`, `owner_id`) → `share_requests(id, requester_id, owner_id)` | NO ACTION | 도메인 3절 |
| UNIQUE | `uq_shares_share_request_id` | (`share_request_id`). 요청 하나에 공유 최대 하나 | | 도메인 3절 "승인 시 생성" |
| UNIQUE | `uq_shares_id_owner_id` | (`id`, `owner_id`). 3.7 복합 FK의 참조 대상 | | 3.7 |
| UNIQUE(부분 인덱스) | `uq_shares_requester_id_owner_id` | (`requester_id`, `owner_id`) WHERE `status = 'active'` | | Q-06, FR-13의 4번, PR-09 |
| CHECK | `ck_shares_status` | `status IN ('active', 'ended')` | | 6절 상태도, PR-17 |
| CHECK | `ck_shares_ended_at` | `(status = 'ended') = (ended_at IS NOT NULL)` | | SH-01 |

| 인덱스 | 컬럼 | 용도 |
|---|---|---|
| `ix_shares_owner_id_status` (제안) | (`owner_id`, `status`) | "내가 공유 중" 목록(WF-08) |

- 요청자 쪽 조회(공유 범위 PR-11, "공유받는 중" WF-08)는 `uq_shares_requester_id_owner_id`가 처리한다.
- 복합 FK가 공유의 당사자를 요청의 당사자와 같게 보장한다. 요청이 `approved` 상태인지는 승인 트랜잭션(PR-13)에서 요청 상태 변경과 공유 INSERT를 함께 해 보장한다.
- 취소(`cancel`)와 중단(`stop`)은 PR-17에서 구분하지만 둘 다 `ended`로 끝나며, 누가 끝냈는지를 요구하는 FR이 없어 컬럼을 두지 않았다. 필요하면 로그(PR-33)로 남긴다.

### 3.7 shared_categories

| 컬럼 | 타입 | NULL | 기본값 | 설명 | 근거 |
|---|---|---|---|---|---|
| `id` | bigint | N | identity | 행 id | PR-19 |
| `share_id` | bigint | N | | 공유 → `shares.id` | BR-11 |
| `category_id` | bigint | N | | 공유 대상 카테고리 → `categories.id` | BR-11, BR-12 |
| `owner_id` | bigint | N | | 공유와 카테고리의 소유자(일치 검증용) | BR-11 |
| `created_at` | timestamptz | N | now() | 추가 시각 | PR-19 |

| 종류 | 이름 | 정의 | 삭제 동작 | 근거 |
|---|---|---|---|---|
| PK | `pk_shared_categories` | (`id`) | | PR-19 |
| FK | `fk_shared_categories_share_id_owner_id` | (`share_id`, `owner_id`) → `shares(id, owner_id)` | NO ACTION | BR-11 |
| FK | `fk_shared_categories_category_id_owner_id` | (`category_id`, `owner_id`) → `categories(id, owner_id)` | NO ACTION | Q-12, FR-03의 5번 |
| UNIQUE | `uq_shared_categories_share_id_category_id` | (`share_id`, `category_id`) | | Q-06 |

| 인덱스 | 컬럼 | 용도 |
|---|---|---|
| `ix_shared_categories_category_id` (제안) | (`category_id`) | 카테고리가 공유 중인지 확인(FR-03의 4~5번, Q-12), 카테고리 삭제 시 FK 검사 |

- 두 복합 FK로 "소유자가 자신의 카테고리만 공유한다"를 DB가 보장한다(PR-02의 서버 검사를 DB에서도 한 번 더).
- 이 테이블에는 공유 중인 공유의 카테고리만 남긴다(4절 D-6). 그래서 카테고리 쪽 FK의 NO ACTION이 곧 Q-12(공유 중인 카테고리 삭제 거부)가 된다.
- 공유 중인 공유에 카테고리가 하나 이상 남아야 한다(BR-11, Q-06의 마지막 카테고리)는 행 수 조건이라 제약으로 표현하지 않는다. `share.rules`가 판정하고, 변경 트랜잭션은 `shares` 행을 `FOR UPDATE`로 잠근 뒤 행을 바꾼다(제안).

### 3.8 sessions

| 컬럼 | 타입 | NULL | 기본값 | 설명 | 근거 |
|---|---|---|---|---|---|
| `id` | uuid | N | gen_random_uuid() | 세션 id. 액세스 토큰의 `sid` 클레임 | NFR-06, PR-36 |
| `user_id` | bigint | N | | 로그인한 사용자 → `users.id` | FR-01의 8번 |
| `created_at` | timestamptz | N | now() | 로그인 시각 | PR-19 |
| `revoked_at` | timestamptz | Y | | 폐기 시각(로그아웃, 재사용 탐지). NULL이면 유효 | FR-01의 5번, 9번 |

| 종류 | 이름 | 정의 | 삭제 동작 | 근거 |
|---|---|---|---|---|
| PK | `pk_sessions` | (`id`) | | PR-19 |
| FK | `fk_sessions_user_id` | `user_id` → `users(id)` | CASCADE | 인증 부속 데이터 |

- 사용자 FK 이름은 PR-19의 `<참조 역할>_id`에 따라 `user_id`로 했다. 세션의 사용자는 도메인의 소유자·요청자 역할이 아니기 때문이다.
- `middleware/authenticate`는 `sid`로 PK를 조회해 `revoked_at IS NULL`을 확인한다(PR-36).

### 3.9 refresh_tokens (제안)

| 컬럼 | 타입 | NULL | 기본값 | 설명 | 근거 |
|---|---|---|---|---|---|
| `id` | bigint | N | identity | 행 id | PR-19 |
| `session_id` | uuid | N | | 세션 → `sessions.id` | PR-36 |
| `token_hash` | bytea | N | | 리프레시 토큰의 SHA-256 해시(제안). 원문은 저장하지 않음 | NFR-06, PR-30 |
| `expires_at` | timestamptz | N | | 만료 시각. 발급 시각 + `JWT_REFRESH_TTL`(기본 14일) | FR-01의 6~7번, PR-28 |
| `replaced_at` | timestamptz | Y | | 새 토큰으로 교체된 시각. NULL이면 현재 토큰 | FR-01의 9번 |
| `created_at` | timestamptz | N | now() | 발급 시각 | PR-19 |

| 종류 | 이름 | 정의 | 삭제 동작 | 근거 |
|---|---|---|---|---|
| PK | `pk_refresh_tokens` | (`id`) | | PR-19 |
| FK | `fk_refresh_tokens_session_id` | `session_id` → `sessions(id)` | CASCADE | PR-36 |
| UNIQUE | `uq_refresh_tokens_token_hash` | (`token_hash`) | | 갱신 시 조회 |
| UNIQUE(부분 인덱스) | `uq_refresh_tokens_session_id` | (`session_id`) WHERE `replaced_at IS NULL` | | 세션당 현재 토큰 하나(PR-36 회전) |

- 만료 시각은 토큰을 발급할 때 서버가 설정 값으로 계산해 넣는다. DB 기본값으로 두지 않는 이유는 수명을 코드나 스키마에 쓰지 않기 위해서다(PR-28, PR-36).
- 만료·폐기된 행의 정리 주기는 문서에 없다. (제안) 세션 폐기 후 또는 만료 후 일정 기간이 지나면 지운다. 정리 방식은 배포(P-03)와 함께 정한다.

## 4. 설계 결정

| 번호 | 결정 | 근거 | 대안 (채택하지 않은 이유) |
|---|---|---|---|
| D-1 | 반복 일정은 `schedules` 한 행에 `recurrence`와 `recurrence_end_date`로 저장하고, 회차는 저장하지 않고 서버가 조회 때 계산한다 | BR-09, PR-12, `recurrence.rules`(2.2절) | 회차를 행으로 미리 만듦: BR-09 위반, 무기한 반복(Q-04)을 저장할 수 없음 |
| D-2 | 반복 일정의 회차 완료는 `occurrence_completions`의 (`schedule_id`, `occurrence_start_date`) 행으로, 비반복 일정의 완료는 `schedules.is_completed`로 표현한다. CHECK가 반복 일정의 `is_completed`를 거짓으로 고정한다 | Q-02, ST-01, ST-03, FR-19의 3번 | 비반복 일정도 회차 하나로 보고 회차 완료 테이블만 사용: 모델은 하나로 줄지만 가장 흔한 비반복 일정의 목록 조회마다 조인이 필요함 |
| D-3 | 회차 키는 회차의 시작일자다. 회차 번호를 쓰지 않는다 | Q-04(말일 보정), Q-14(캘린더에서 회차 선택) | 회차 번호(n번째): 캘린더가 날짜로 회차를 고르므로 변환이 매번 필요하고, 시작일 변경 시 의미가 바뀜 |
| D-4 | 일자는 `date`, 시간은 `time`(시간대 없음)으로 나눠 저장하고 일시를 `timestamptz`로 합치지 않는다. "오늘"은 서버가 `APP_TIMEZONE`(Asia/Seoul)으로 계산해 파라미터로 넘기며, SQL에서 `CURRENT_DATE`를 쓰지 않는다(DB 세션 시간대에 따라 달라짐) | PR-20, P-02, ST-02, Q-01, PR-26, FR-06의 4번 | `timestamptz` 하나로 저장: 종일 일정(시간 NULL, BR-05)을 표현할 수 없고 기준 시간대에 따라 일자가 바뀜 |
| D-5 | 일정의 카테고리 FK는 (`category_id`, `owner_id`) 복합 FK이고 삭제 동작은 NO ACTION이다. 카테고리 삭제(Q-08)는 한 트랜잭션에서 일정을 '기본'으로 옮긴 뒤 카테고리를 지운다. 그 사이 일정이 추가되면 FK가 삭제를 막아 일정이 사라지지 않는다 | Q-08, FR-03의 2번, PR-13 | ON DELETE SET NULL/CASCADE: '기본'으로 옮기지 못하거나 일정이 사라짐(FR-03의 2번 위반) |
| D-6 | 공유가 끝나면(`cancel`, `stop`) `shares`는 `ended`와 `ended_at`으로 남기고 `shared_categories` 행은 같은 트랜잭션에서 지운다. 따라서 카테고리 쪽 FK(NO ACTION)가 공유 중인 카테고리의 삭제를 DB에서 거부한다(Q-12). 사용자에게 보일 안내는 서비스가 미리 판정해 고른다 | Q-12, FR-03의 5번, SH-01, PR-09 | 종료 후에도 카테고리 행 보존 + FK CASCADE: 종료된 공유의 범위 이력은 남지만 Q-12를 서비스 검사로만 지키게 되어 동시 요청에서 공유 중인 카테고리가 지워질 수 있음. 종료된 공유의 카테고리를 보여주는 FR은 없음 |
| D-7 | 종료된 공유는 되살리지 않고, 재요청은 새 `share_requests` 행과 새 `shares` 행을 만든다. 부분 유일 인덱스가 `active`, `pending`만 대상이라 이력 행이 재요청을 막지 않는다 | SH-02, FR-16의 3번, Q-05, Q-06, Q-13 | 기존 행을 `active`로 되돌림: SH-02 위반, 승인 이력이 덮어써짐 |
| D-8 | 일정 삭제 시 회차 완료 기록은 FK CASCADE로 함께 지운다. 반복 전체 삭제(Q-03)도 같다 | Q-03, FR-05의 2번, FR-18의 3번 | NO ACTION 후 서비스가 먼저 삭제: 같은 결과에 코드만 늘어남 |
| D-9 | 비밀번호는 느린 해시(제안: bcrypt 또는 argon2), 리프레시 토큰은 SHA-256 해시(제안)만 저장한다. 리프레시 토큰은 무작위 고엔트로피 값이라 빠른 해시로 충분하고, 해시 값으로 바로 조회해야 하므로 솔트를 쓰는 느린 해시는 맞지 않는다. 액세스 토큰은 저장하지 않는다 | NFR-04, NFR-06, PR-30, PR-36 | 토큰 원문 저장: DB 유출 시 바로 세션 탈취. 토큰도 bcrypt: 해시로 찾을 수 없어 세션 id를 토큰에 넣어야 함 |
| D-10 | 회전과 재사용 탐지: 갱신은 `token_hash`로 행을 찾아, `replaced_at`이 NULL이고 만료 전이며 세션이 유효하면 `UPDATE ... SET replaced_at = now() WHERE id = $1 AND replaced_at IS NULL`로 교체하고 새 행을 넣는다. `replaced_at`이 이미 있으면 재사용으로 보고 `sessions.revoked_at`을 채운다. 로그아웃은 해당 세션의 `revoked_at`만 채운다 | FR-01의 5번, 8번, 9번, PR-36 | `sessions`에 현재·직전 토큰 해시 두 컬럼만 둠: 테이블은 하나 줄지만 두 번 이상 전의 토큰 재사용을 탐지하지 못함 |
| D-11 | 동시성에서 지켜야 할 유일성은 부분 유일 인덱스로 보장한다: BR-02(`uq_categories_owner_id_name`), Q-05(`uq_share_requests_requester_id_owner_id`), Q-06(`uq_shares_requester_id_owner_id`). 위반 시 PostgreSQL 오류 23505를 409로 바꾼다(PR-32) | PR-09, PR-13, PR-34 | 서비스의 조회 후 삽입만 사용: 동시 요청 두 개가 모두 통과할 수 있음 |
| D-12 | 반복 종료일이 시작일자보다 빠르면 CHECK로 거부한다(Q-17 확정). 종료일 당일에 시작하는 회차는 포함하며 이 판정은 `recurrence.rules`가 한다 | Q-04, Q-17 | 허용하고 회차 0개로 처리: 첫 회차도 보이지 않는 일정이 생김 |
| D-13 | 반복 일정의 시작일자가 바뀌는 변경(드래그, 수정, Q-03)에서 기존 회차 완료 기록은 Q-16으로 확정했다. 드래그처럼 모든 회차가 같은 간격으로 이동하면 `occurrence_start_date`도 같은 일수만큼 옮기고, 주기·시작일자를 수정하면 기록을 지운다. 둘 다 일정 변경과 한 트랜잭션이다(PR-13) | Q-02, Q-03, Q-16, FR-18의 3번 | 그대로 둠: 더 이상 회차가 아닌 날짜의 기록이 남아 상태 판정(Q-02)이 틀어짐 |

## 5. 쿼리 관점 점검

| 조회 | 처리 방식 | 사용하는 제약·인덱스 | 판정 |
|---|---|---|---|
| 공유 범위(PR-11, BR-12, FR-15의 1번) | 자신의 카테고리(`categories.owner_id = 나`) ∪ 공유 중인 공유의 카테고리(`shares.requester_id = 나 AND status = 'active'` ⋈ `shared_categories`). 클라이언트 선택(VR-01~VR-03)과 교집합 | `uq_categories_owner_id_name`(선두 `owner_id`), `uq_shares_requester_id_owner_id`(부분), `uq_shared_categories_share_id_category_id` | 가능. 종료된 공유는 카테고리 행이 없어 자동으로 빠짐(SH-01) |
| 일정 목록 필터·정렬(FR-07, FR-08, FR-19의 2번, 4번) | SQL은 범위 카테고리와 기간 겹침으로 좁힌다: `category_id = ANY($ids) AND start_date <= $to AND (recurrence = 'none' AND end_date >= $from OR recurrence <> 'none' AND (recurrence_end_date IS NULL OR recurrence_end_date >= $from))`. 상태(VR-05)·회차 겹침(VR-07)·정렬(Q-09)은 서비스가 rules로 계산(PR-12). 반복 일정의 완료 기록은 `schedule_id = ANY(...)`로 한 번에 읽음 | `ix_schedules_category_id_start_date`, `uq_occurrence_completions_schedule_id_occurrence_start_date` | 가능. 기간 미지정이면 기간 조건을 뺀다 |
| 캘린더 기간 조회(FR-09, FR-10, VR-10) | 목록과 같은 SQL에 화면 범위를 `$from`, `$to`로 넣고, 서비스가 회차를 펼침. 완료 기록은 `schedule_id = ANY(...) AND occurrence_start_date BETWEEN ...` | 위와 같음 | 가능 |
| 일정 단건 조회·변경 권한(FR-05, FR-06의 3번, FR-12의 3번) | PK 조회 후 `category_id`가 공유 범위에 있는지(조회), `owner_id = 나`인지(변경) 판정 | `pk_schedules`, 공유 범위 조회 | 가능 |
| 카테고리 삭제 전 공유 여부(FR-03의 4~5번, Q-12) | `shared_categories`에서 해당 카테고리 또는 '기본'의 행 존재 확인 | `ix_shared_categories_category_id`, `uq_categories_owner_id_is_default` | 가능 |
| 상대 찾기(Q-10, FR-13의 1번) | `email = $1` 정확 일치 | `uq_users_email` | 가능. 부분 검색 인덱스는 만들지 않음 |
| 공유 요청 생성 검사(FR-13의 4번) | 대기 요청은 부분 유일 인덱스가 거부, 공유 중 여부는 `shares` 조회 | `uq_share_requests_requester_id_owner_id`, `uq_shares_requester_id_owner_id` | 가능 |
| 보낸·받은 요청, 공유 관리 목록(WF-06~WF-08) | 요청자·소유자 id와 상태로 조회, 상대 이메일은 `users` 조인 | `ix_share_requests_requester_id`, `ix_share_requests_owner_id_status`, `ix_shares_owner_id_status`, `uq_shares_requester_id_owner_id` | 가능 |
| 액세스 토큰의 세션 확인(FR-01의 5번, 7번) | `sessions` PK 조회, `revoked_at IS NULL` | `pk_sessions` | 가능 |
| 토큰 갱신(FR-01의 6번, 9번) | 받은 토큰을 해시해 조회 → 세션 PK 조회 → 조건부 UPDATE와 INSERT | `uq_refresh_tokens_token_hash`, `uq_refresh_tokens_session_id`(부분), `pk_sessions` | 가능 |
| 성공 지표 집계(PRD 1절) | `users` 수, `schedules` 수(반복 일정도 한 행, BR-09) | 전체 집계 | 가능. 통계 화면 없음 |

## 6. 추적표와 변경 이력

### 6.1 추적표

| 테이블·제약 | 근거 규칙 |
|---|---|
| `users`, `uq_users_email` | BR-01, FR-01의 1~2번, Q-10, NFR-04, PR-30 |
| `categories`, `uq_categories_owner_id_name` | BR-02, FR-02의 2번, PR-09 |
| `uq_categories_owner_id_is_default`, `ck_categories_default_name`, `trg_categories_protect_default`(제안) | BR-03, FR-01의 4번, FR-03의 3번, Q-08 |
| `schedules`, `fk_schedules_category_id_owner_id` | BR-03, BR-04, FR-04의 2번, Q-08, FR-03의 2번 |
| `ck_schedules_time_pair` | BR-05, FR-04의 3번 |
| `ck_schedules_end_not_before_start` | BR-06, FR-04의 4번 |
| `ck_schedules_recurrence`, `ck_schedules_recurrence_end_date` | BR-08, BR-09, Q-04, FR-18의 1번, 4번 |
| `ck_schedules_completed_non_recurring`, `occurrence_completions` | ST-01, ST-03, ST-04, Q-02, Q-14, FR-06의 2번, FR-19의 3번 |
| `share_requests`, `ck_share_requests_reason_length` | BR-10, FR-13의 1~2번 |
| `ck_share_requests_status`, `uq_share_requests_requester_id_owner_id` | 6절 상태도, Q-05, Q-13, FR-13의 4~6번, FR-14의 3~4번 |
| `shares`, `uq_shares_share_request_id`, `ck_shares_status`, `ck_shares_ended_at` | BR-11, BR-13, SH-01, SH-02, Q-11, FR-16 |
| `uq_shares_requester_id_owner_id` | Q-06, FR-13의 4번 |
| `shared_categories`와 두 복합 FK | BR-11, BR-12, Q-06, Q-07, Q-12, FR-03의 5번, FR-15의 1번, FR-17 |
| `sessions` | NFR-06, PR-36, FR-01의 5번, 7번, 8번 |
| `refresh_tokens`(제안) | NFR-06, PR-36, FR-01의 6번, 9번, 10번 |
| 일자·시간 분리, "오늘" 파라미터 | PR-20, P-02, ST-02, Q-01, PR-26 |
| 이름 규칙, 열거 값 CHECK, 마이그레이션 | PR-17, PR-19, PR-34 |

### 6.2 변경 이력

| 버전 | 날짜 | 변경 내용 |
|---|---|---|
| 0.3 | 2026-12-16 | PRD v0.13 기준으로 참조 갱신(P-03에 배포 대상 Vercel, Docker 미사용 기록). 내용 변경 없음 |
| 0.2 | 2026-12-16 | U-01~U-06 확정 반영(Q-15~Q-20): 이메일 정규화, 자기 요청 거부 CHECK 포함, 반복 종료일 CHECK와 회차 완료 기록 처리의 (제안) 표기 제거 |
| 0.1 | 2026-12-16 | 최초 초안 작성 (도메인 정의서 v0.4, PRD v0.11, 사용자 시나리오 v0.8, 와이어프레임 v0.6, 구조 설계 원칙 v0.9 기준) |
