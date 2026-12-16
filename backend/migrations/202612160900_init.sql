-- TCalendar 데이터베이스 스키마 (PostgreSQL 17)
-- 버전 0.2 (2026-12-16, 승인 전). 기준: docs/7-erd.md v0.2
-- 변경 이력: 0.2 자기 요청 거부 CHECK 추가(Q-19), 이메일 정규화 확정(Q-18), 반복 종료일 CHECK 확정(Q-17) / 0.1 최초 작성
-- (제안)으로 표시된 항목은 ERD의 제안이며 확정이 아니다.
-- 실행: psql -v ON_ERROR_STOP=1 -f 7-schema.sql <데이터베이스>
-- 빈 데이터베이스에 한 번 실행하는 초기 스키마다. 이후 변경은 마이그레이션(PR-34)으로 한다.

BEGIN;

-- 1. users ---------------------------------------------------------------
CREATE TABLE users (
    id            bigint GENERATED ALWAYS AS IDENTITY,
    email         text        NOT NULL,   -- 공백 제거와 소문자 정규화는 서비스가 한다(Q-18)
    password_hash text        NOT NULL,   -- 느린 단방향 해시. 원문 저장 금지(NFR-04)
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_users PRIMARY KEY (id),
    CONSTRAINT uq_users_email UNIQUE (email)
);

-- 2. categories ----------------------------------------------------------
CREATE TABLE categories (
    id         bigint GENERATED ALWAYS AS IDENTITY,
    owner_id   bigint      NOT NULL,
    name       text        NOT NULL,
    is_default boolean     NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_categories PRIMARY KEY (id),
    CONSTRAINT fk_categories_owner_id FOREIGN KEY (owner_id)
        REFERENCES users (id) ON DELETE NO ACTION,
    CONSTRAINT uq_categories_owner_id_name UNIQUE (owner_id, name),
    CONSTRAINT uq_categories_id_owner_id UNIQUE (id, owner_id),   -- 복합 FK 참조 대상
    CONSTRAINT ck_categories_name_length CHECK (char_length(name) BETWEEN 1 AND 30),  -- (제안)
    CONSTRAINT ck_categories_default_name CHECK (NOT is_default OR name = '기본')
);

-- 사용자당 '기본' 카테고리는 최대 하나(BR-03)
CREATE UNIQUE INDEX uq_categories_owner_id_is_default
    ON categories (owner_id) WHERE is_default;

-- '기본' 카테고리의 삭제와 이름·소유자 변경 거부(FR-03의 3번) (제안)
CREATE FUNCTION fn_categories_protect_default() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.is_default THEN
        IF TG_OP = 'DELETE' THEN
            RAISE EXCEPTION '기본 카테고리는 삭제할 수 없다' USING ERRCODE = '23000';
        END IF;
        IF NEW.is_default IS DISTINCT FROM OLD.is_default
           OR NEW.name IS DISTINCT FROM OLD.name
           OR NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
            RAISE EXCEPTION '기본 카테고리는 수정할 수 없다' USING ERRCODE = '23000';
        END IF;
    END IF;
    RETURN CASE TG_OP WHEN 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

CREATE TRIGGER trg_categories_protect_default
    BEFORE UPDATE OR DELETE ON categories
    FOR EACH ROW EXECUTE FUNCTION fn_categories_protect_default();

-- 3. schedules -----------------------------------------------------------
CREATE TABLE schedules (
    id                  bigint GENERATED ALWAYS AS IDENTITY,
    owner_id            bigint      NOT NULL,
    category_id         bigint      NOT NULL,
    title               text        NOT NULL,
    start_date          date        NOT NULL,   -- 반복 일정은 첫 회차의 시작
    end_date            date        NOT NULL,
    start_time          time,                   -- NULL이면 종일(BR-05)
    end_time            time,
    recurrence          text        NOT NULL DEFAULT 'none',
    recurrence_end_date date,                   -- NULL이면 무기한(Q-04)
    is_completed        boolean     NOT NULL DEFAULT false,  -- 비반복 일정의 완료 여부
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_schedules PRIMARY KEY (id),
    CONSTRAINT fk_schedules_owner_id FOREIGN KEY (owner_id)
        REFERENCES users (id) ON DELETE NO ACTION,
    -- 일정의 소유자 = 카테고리의 소유자를 보장한다
    CONSTRAINT fk_schedules_category_id_owner_id FOREIGN KEY (category_id, owner_id)
        REFERENCES categories (id, owner_id) ON DELETE NO ACTION,
    CONSTRAINT ck_schedules_title_length CHECK (char_length(title) BETWEEN 1 AND 100),  -- (제안)
    CONSTRAINT ck_schedules_time_pair CHECK ((start_time IS NULL) = (end_time IS NULL)),
    CONSTRAINT ck_schedules_end_not_before_start CHECK (
        end_date > start_date
        OR (end_date = start_date AND (start_time IS NULL OR end_time >= start_time))
    ),
    CONSTRAINT ck_schedules_recurrence CHECK (
        recurrence IN ('none', 'yearly', 'monthly', 'weekly', 'daily')
    ),
    CONSTRAINT ck_schedules_recurrence_end_date CHECK (
        recurrence <> 'none' OR recurrence_end_date IS NULL
    ),
    CONSTRAINT ck_schedules_recurrence_end_after_start CHECK (  -- Q-17, D-12
        recurrence_end_date IS NULL OR recurrence_end_date >= start_date
    ),
    CONSTRAINT ck_schedules_completed_non_recurring CHECK (
        recurrence = 'none' OR NOT is_completed
    )
);

CREATE INDEX ix_schedules_category_id_start_date  -- (제안)
    ON schedules (category_id, start_date);

-- 4. occurrence_completions ----------------------------------------------
CREATE TABLE occurrence_completions (
    id                    bigint GENERATED ALWAYS AS IDENTITY,
    schedule_id           bigint      NOT NULL,
    occurrence_start_date date        NOT NULL,  -- 완료한 회차의 시작일자
    created_at            timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_occurrence_completions PRIMARY KEY (id),
    CONSTRAINT fk_occurrence_completions_schedule_id FOREIGN KEY (schedule_id)
        REFERENCES schedules (id) ON DELETE CASCADE,
    CONSTRAINT uq_occurrence_completions_schedule_id_occurrence_start_date
        UNIQUE (schedule_id, occurrence_start_date)
);

-- 5. share_requests ------------------------------------------------------
CREATE TABLE share_requests (
    id           bigint GENERATED ALWAYS AS IDENTITY,
    requester_id bigint      NOT NULL,
    owner_id     bigint      NOT NULL,
    reason       text        NOT NULL,
    status       text        NOT NULL DEFAULT 'pending',
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_share_requests PRIMARY KEY (id),
    CONSTRAINT fk_share_requests_requester_id FOREIGN KEY (requester_id)
        REFERENCES users (id) ON DELETE NO ACTION,
    CONSTRAINT fk_share_requests_owner_id FOREIGN KEY (owner_id)
        REFERENCES users (id) ON DELETE NO ACTION,
    CONSTRAINT uq_share_requests_id_requester_id_owner_id UNIQUE (id, requester_id, owner_id),
    CONSTRAINT ck_share_requests_reason_length CHECK (char_length(reason) BETWEEN 1 AND 200),
    CONSTRAINT ck_share_requests_status CHECK (
        status IN ('pending', 'approved', 'rejected', 'withdrawn')
    ),
    CONSTRAINT ck_share_requests_not_self CHECK (requester_id <> owner_id)  -- 자기 요청 거부(Q-19)
);

-- 같은 상대에게 대기 요청은 하나(Q-05)
CREATE UNIQUE INDEX uq_share_requests_requester_id_owner_id
    ON share_requests (requester_id, owner_id) WHERE status = 'pending';
CREATE INDEX ix_share_requests_requester_id ON share_requests (requester_id);          -- (제안)
CREATE INDEX ix_share_requests_owner_id_status ON share_requests (owner_id, status);   -- (제안)

-- 6. shares --------------------------------------------------------------
CREATE TABLE shares (
    id               bigint GENERATED ALWAYS AS IDENTITY,
    share_request_id bigint      NOT NULL,
    requester_id     bigint      NOT NULL,
    owner_id         bigint      NOT NULL,
    status           text        NOT NULL DEFAULT 'active',
    created_at       timestamptz NOT NULL DEFAULT now(),
    ended_at         timestamptz,
    CONSTRAINT pk_shares PRIMARY KEY (id),
    -- 공유의 당사자는 요청의 당사자와 같아야 한다
    CONSTRAINT fk_shares_share_request_id_requester_id_owner_id
        FOREIGN KEY (share_request_id, requester_id, owner_id)
        REFERENCES share_requests (id, requester_id, owner_id) ON DELETE NO ACTION,
    CONSTRAINT uq_shares_share_request_id UNIQUE (share_request_id),
    CONSTRAINT uq_shares_id_owner_id UNIQUE (id, owner_id),   -- 복합 FK 참조 대상
    CONSTRAINT ck_shares_status CHECK (status IN ('active', 'ended')),
    CONSTRAINT ck_shares_ended_at CHECK ((status = 'ended') = (ended_at IS NOT NULL))
);

-- 같은 요청자·소유자 사이 공유 중인 공유는 하나(Q-06)
CREATE UNIQUE INDEX uq_shares_requester_id_owner_id
    ON shares (requester_id, owner_id) WHERE status = 'active';
CREATE INDEX ix_shares_owner_id_status ON shares (owner_id, status);  -- (제안)

-- 7. shared_categories ---------------------------------------------------
-- 공유 중인 공유의 카테고리만 남긴다. 공유가 끝나면 서비스가 같은 트랜잭션에서 지운다(D-6).
CREATE TABLE shared_categories (
    id          bigint GENERATED ALWAYS AS IDENTITY,
    share_id    bigint      NOT NULL,
    category_id bigint      NOT NULL,
    owner_id    bigint      NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_shared_categories PRIMARY KEY (id),
    CONSTRAINT fk_shared_categories_share_id_owner_id FOREIGN KEY (share_id, owner_id)
        REFERENCES shares (id, owner_id) ON DELETE NO ACTION,
    -- NO ACTION이므로 공유 중인 카테고리의 삭제를 DB가 거부한다(Q-12)
    CONSTRAINT fk_shared_categories_category_id_owner_id FOREIGN KEY (category_id, owner_id)
        REFERENCES categories (id, owner_id) ON DELETE NO ACTION,
    CONSTRAINT uq_shared_categories_share_id_category_id UNIQUE (share_id, category_id)
);

CREATE INDEX ix_shared_categories_category_id ON shared_categories (category_id);  -- (제안)

-- 8. sessions ------------------------------------------------------------
CREATE TABLE sessions (
    id         uuid        NOT NULL DEFAULT gen_random_uuid(),  -- 액세스 토큰의 sid
    user_id    bigint      NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    revoked_at timestamptz,                                    -- NULL이면 유효
    CONSTRAINT pk_sessions PRIMARY KEY (id),
    CONSTRAINT fk_sessions_user_id FOREIGN KEY (user_id)
        REFERENCES users (id) ON DELETE CASCADE
);

-- 9. refresh_tokens (제안) -----------------------------------------------
CREATE TABLE refresh_tokens (
    id          bigint GENERATED ALWAYS AS IDENTITY,
    session_id  uuid        NOT NULL,
    token_hash  bytea       NOT NULL,   -- SHA-256 해시(제안). 원문 저장 금지
    expires_at  timestamptz NOT NULL,   -- 발급 시각 + JWT_REFRESH_TTL. 서버가 계산해 넣는다
    replaced_at timestamptz,            -- NULL이면 현재 토큰
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_refresh_tokens PRIMARY KEY (id),
    CONSTRAINT fk_refresh_tokens_session_id FOREIGN KEY (session_id)
        REFERENCES sessions (id) ON DELETE CASCADE,
    CONSTRAINT uq_refresh_tokens_token_hash UNIQUE (token_hash)
);

-- 세션당 현재 토큰은 하나(회전)
CREATE UNIQUE INDEX uq_refresh_tokens_session_id
    ON refresh_tokens (session_id) WHERE replaced_at IS NULL;

COMMIT;
