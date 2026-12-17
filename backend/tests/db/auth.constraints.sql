-- DB-04 인증 계열 제약 검증: users, sessions, refresh_tokens
-- 근거: FR-01의 2번, 5번, 8번, 9번, Q-10, Q-18(U-04), NFR-06, PR-36, 7-erd.md 3.1, 3.8, 3.9, D-10
-- 실행(테스트 DB만): psql "$TEST_DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -f tests/db/auth.constraints.sql
--   또는 backend/에서 npm run test:db. 모든 변경은 마지막에 ROLLBACK한다.

BEGIN;
\ir _helpers.sql

-- 준비 데이터
INSERT INTO users (email, password_hash) VALUES
    ('dup@t.com', 'h'), ('owner@t.com', 'h'), ('plain@t.com', 'h');
INSERT INTO categories (owner_id, name, is_default) VALUES
    (pg_temp.uid('owner@t.com'), '기본', true),
    (pg_temp.uid('owner@t.com'), '업무', false);

-- DB FR-01-2 같은 이메일 거부 ------------------------------------------
DO $$ BEGIN
    PERFORM pg_temp.expect_error('DB FR-01-2 같은 이메일 INSERT는 23505',
        $q$INSERT INTO users (email, password_hash) VALUES ('dup@t.com', 'h2')$q$, '23505', 'uq_users_email');
END $$;

-- DB U-04 대소문자·공백만 다른 이메일은 DB가 막지 않는다(서비스 정규화 필요, Q-18) ----
DO $$ BEGIN
    PERFORM pg_temp.expect_ok('DB U-04 A@x.com INSERT 허용',
        $q$INSERT INTO users (email, password_hash) VALUES ('A@x.com', 'h')$q$);
    PERFORM pg_temp.expect_ok('DB U-04 a@x.com INSERT 허용(대소문자만 다름)',
        $q$INSERT INTO users (email, password_hash) VALUES ('a@x.com', 'h')$q$);
    PERFORM pg_temp.expect_ok('DB U-04 앞뒤 공백 있는 " a@x.com " INSERT 허용',
        $q$INSERT INTO users (email, password_hash) VALUES (' a@x.com ', 'h')$q$);
    PERFORM pg_temp.expect_true('DB U-04 lower(trim(email))=a@x.com인 행이 3개(DB는 정규화하지 않음)',
        (SELECT count(*) FROM users WHERE lower(btrim(email)) = 'a@x.com') = 3,
        '서비스가 저장 전 trim+소문자 정규화를 해야 한다(Q-18, BE-05)');
END $$;

-- DB FR-01-9 세션당 현재 토큰 하나, token_hash 유일 ----------------------
INSERT INTO sessions (id, user_id) VALUES
    ('00000000-0000-0000-0000-000000000001', pg_temp.uid('owner@t.com')),
    ('00000000-0000-0000-0000-000000000002', pg_temp.uid('owner@t.com')),
    ('00000000-0000-0000-0000-000000000003', pg_temp.uid('plain@t.com'));

DO $$ BEGIN
    PERFORM pg_temp.expect_ok('DB FR-01-9 세션의 첫 현재 토큰 INSERT 허용',
        $q$INSERT INTO refresh_tokens (session_id, token_hash, expires_at)
           VALUES ('00000000-0000-0000-0000-000000000001', sha256('t1'::bytea), now() + interval '14 days')$q$);
    PERFORM pg_temp.expect_error('DB FR-01-9 같은 세션의 두 번째 replaced_at IS NULL 토큰은 23505',
        $q$INSERT INTO refresh_tokens (session_id, token_hash, expires_at)
           VALUES ('00000000-0000-0000-0000-000000000001', sha256('t2'::bytea), now() + interval '14 days')$q$,
        '23505', 'uq_refresh_tokens_session_id');
    PERFORM pg_temp.expect_ok('DB FR-01-9 다른 세션의 현재 토큰은 허용',
        $q$INSERT INTO refresh_tokens (session_id, token_hash, expires_at)
           VALUES ('00000000-0000-0000-0000-000000000002', sha256('s2'::bytea), now() + interval '14 days')$q$);
    PERFORM pg_temp.expect_ok('DB FR-01-9 회전: 현재 토큰을 교체 처리(D-10의 UPDATE)',
        $q$UPDATE refresh_tokens SET replaced_at = now()
           WHERE token_hash = sha256('t1'::bytea) AND replaced_at IS NULL$q$);
    PERFORM pg_temp.expect_ok('DB FR-01-9 교체 뒤 새 현재 토큰 INSERT 허용',
        $q$INSERT INTO refresh_tokens (session_id, token_hash, expires_at)
           VALUES ('00000000-0000-0000-0000-000000000001', sha256('t2'::bytea), now() + interval '14 days')$q$);
    PERFORM pg_temp.expect_error('DB FR-01-9 같은 token_hash(교체된 토큰 해시 재사용)는 23505',
        $q$INSERT INTO refresh_tokens (session_id, token_hash, expires_at, replaced_at)
           VALUES ('00000000-0000-0000-0000-000000000003', sha256('t1'::bytea), now() + interval '14 days', now())$q$,
        '23505', 'uq_refresh_tokens_token_hash');
END $$;

-- 외래 키와 삭제 동작 -------------------------------------------------
DO $$ BEGIN
    PERFORM pg_temp.expect_error('DB FK 없는 사용자의 세션 INSERT는 23503',
        $q$INSERT INTO sessions (user_id) VALUES (-1)$q$, '23503', 'fk_sessions_user_id');
    PERFORM pg_temp.expect_error('DB FK 없는 세션의 refresh_tokens INSERT는 23503',
        $q$INSERT INTO refresh_tokens (session_id, token_hash, expires_at)
           VALUES (gen_random_uuid(), sha256('orphan'::bytea), now())$q$, '23503', 'fk_refresh_tokens_session_id');
    PERFORM pg_temp.expect_ok('DB 세션 DELETE 허용',
        $q$DELETE FROM sessions WHERE id = '00000000-0000-0000-0000-000000000001'$q$);
    PERFORM pg_temp.expect_true('DB 세션 삭제 시 그 세션의 refresh_tokens 2행이 함께 삭제(CASCADE)',
        (SELECT count(*) FROM refresh_tokens WHERE session_id = '00000000-0000-0000-0000-000000000001') = 0
        AND (SELECT count(*) FROM refresh_tokens WHERE session_id = '00000000-0000-0000-0000-000000000002') = 1,
        '다른 세션의 토큰은 남음');
    PERFORM pg_temp.expect_error('DB 카테고리가 있는 사용자 DELETE는 23503(NO ACTION)',
        $q$DELETE FROM users WHERE email = 'owner@t.com'$q$, '23503', 'fk_categories_owner_id');
    PERFORM pg_temp.expect_ok('DB 삭제 대상 사용자의 세션에 토큰 INSERT',
        $q$INSERT INTO refresh_tokens (session_id, token_hash, expires_at)
           VALUES ('00000000-0000-0000-0000-000000000003', sha256('p1'::bytea), now() + interval '14 days')$q$);
    PERFORM pg_temp.expect_ok('DB 카테고리 없는 사용자 DELETE 허용',
        $q$DELETE FROM users WHERE email = 'plain@t.com'$q$);
    PERFORM pg_temp.expect_true('DB 사용자 삭제 시 세션과 그 토큰이 함께 삭제(CASCADE)',
        (SELECT count(*) FROM sessions WHERE id = '00000000-0000-0000-0000-000000000003') = 0
        AND (SELECT count(*) FROM refresh_tokens WHERE session_id = '00000000-0000-0000-0000-000000000003') = 0);
END $$;

DO $$ BEGIN PERFORM pg_temp.summary('auth.constraints.sql'); END $$;
ROLLBACK;
