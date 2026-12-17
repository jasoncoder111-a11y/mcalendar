-- DB-06 공유 계열 제약 검증 + DB-07 자기 요청 거부 CHECK 검증
-- 대상: share_requests, shares, shared_categories의 CHECK, 부분 유일 인덱스, 복합 외래 키, 제안 인덱스
-- 근거: Q-05, Q-06, Q-12, Q-19, BR-10, SH-02, D-6, D-7, D-11, FR-13의 2~6번, FR-16의 3번, 7-erd.md 3.5, U-05
-- 실행(테스트 DB만): psql "$TEST_DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -f tests/db/share.constraints.sql
--   또는 backend/에서 npm run test:db. 모든 변경은 마지막에 ROLLBACK한다.

BEGIN;
\ir _helpers.sql

-- 준비 데이터: r(요청자), o(소유자), x(제3자)
INSERT INTO users (email, password_hash) VALUES ('r@t.com', 'h'), ('o@t.com', 'h'), ('x@t.com', 'h');
INSERT INTO categories (owner_id, name, is_default) VALUES
    (pg_temp.uid('r@t.com'), '기본', true),
    (pg_temp.uid('o@t.com'), '기본', true),
    (pg_temp.uid('o@t.com'), '여행', false),
    (pg_temp.uid('x@t.com'), '기본', true);

-- 요청 INSERT 문 틀: (요청자, 소유자, 이유, 상태)
CREATE FUNCTION pg_temp.req_sql(p_req text, p_own text, p_reason text, p_status text) RETURNS text
LANGUAGE sql AS $$
    SELECT format('INSERT INTO share_requests (requester_id, owner_id, reason, status) VALUES (%s, %s, %s, %L)',
                  pg_temp.uid(p_req), pg_temp.uid(p_own), p_reason, p_status)
$$;

-- DB FR-13-2 이유 길이, 상태 열거 ---------------------------------------
DO $$ BEGIN
    PERFORM pg_temp.expect_error('DB FR-13-2 이유 0자는 23514',
        pg_temp.req_sql('x@t.com', 'o@t.com', $v$''$v$, 'pending'), '23514', 'ck_share_requests_reason_length');
    PERFORM pg_temp.expect_error('DB FR-13-2 이유 201자는 23514',
        pg_temp.req_sql('x@t.com', 'o@t.com', $v$repeat('가', 201)$v$, 'pending'), '23514', 'ck_share_requests_reason_length');
    PERFORM pg_temp.expect_ok('DB FR-13-2 이유 200자는 허용',
        pg_temp.req_sql('x@t.com', 'o@t.com', $v$repeat('가', 200)$v$, 'pending'));
    PERFORM pg_temp.expect_error('DB FR-13-2 상태 열거 밖 값(cancelled)은 23514',
        pg_temp.req_sql('x@t.com', 'r@t.com', $v$'이유'$v$, 'cancelled'), '23514', 'ck_share_requests_status');
    PERFORM pg_temp.expect_error('DB FR-13-2 없는 사용자에게 보내는 요청은 23503',
        format($q$INSERT INTO share_requests (requester_id, owner_id, reason) VALUES (%s, -1, '이유')$q$, pg_temp.uid('x@t.com')),
        '23503', 'fk_share_requests_owner_id');
END $$;

-- DB FR-13-4 같은 쌍의 pending 하나(Q-05), 상태 변경 뒤 새 요청(FR-13의 5~6번) ----
DO $$ BEGIN
    PERFORM pg_temp.expect_ok('DB FR-13-4 r→o 첫 pending 허용',
        pg_temp.req_sql('r@t.com', 'o@t.com', $v$'첫 요청'$v$, 'pending'));
    PERFORM pg_temp.expect_error('DB FR-13-4 같은 (요청자, 소유자)의 두 번째 pending은 23505',
        pg_temp.req_sql('r@t.com', 'o@t.com', $v$'둘째 요청'$v$, 'pending'), '23505', 'uq_share_requests_requester_id_owner_id');
    PERFORM pg_temp.expect_ok('DB FR-13-4 반대 방향 o→r pending은 허용',
        pg_temp.req_sql('o@t.com', 'r@t.com', $v$'반대 방향'$v$, 'pending'));
    PERFORM pg_temp.expect_ok('DB FR-13-5 r→o pending을 rejected로 변경',
        $q$UPDATE share_requests SET status = 'rejected' WHERE reason = '첫 요청'$q$);
    PERFORM pg_temp.expect_ok('DB FR-13-5 거절 뒤 같은 쌍의 새 pending 허용',
        pg_temp.req_sql('r@t.com', 'o@t.com', $v$'재요청'$v$, 'pending'));
    PERFORM pg_temp.expect_ok('DB FR-13-6 r→o pending을 withdrawn으로 변경',
        $q$UPDATE share_requests SET status = 'withdrawn' WHERE reason = '재요청'$q$);
    PERFORM pg_temp.expect_ok('DB FR-13-6 철회 뒤 같은 쌍의 새 pending 허용',
        pg_temp.req_sql('r@t.com', 'o@t.com', $v$'재재요청'$v$, 'pending'));
    PERFORM pg_temp.expect_error('DB FR-13-4 pending이 있는 상태에서 다른 요청을 pending으로 되돌리면 23505',
        $q$UPDATE share_requests SET status = 'pending' WHERE reason = '첫 요청'$q$, '23505', 'uq_share_requests_requester_id_owner_id');
END $$;

-- DB Q-06 같은 쌍의 active 공유 하나, 종료 뒤 새 공유(D-7) -------------------
UPDATE share_requests SET status = 'approved' WHERE reason IN ('재재요청');
INSERT INTO share_requests (requester_id, owner_id, reason, status) VALUES
    (pg_temp.uid('r@t.com'), pg_temp.uid('o@t.com'), '승인2', 'approved'),
    (pg_temp.uid('r@t.com'), pg_temp.uid('o@t.com'), '승인3', 'approved');

CREATE FUNCTION pg_temp.rid(p_reason text) RETURNS bigint
LANGUAGE sql AS $$ SELECT id FROM share_requests WHERE reason = p_reason $$;

DO $$ BEGIN
    PERFORM pg_temp.expect_ok('DB Q-06 승인된 요청으로 active 공유 INSERT 허용',
        format($q$INSERT INTO shares (share_request_id, requester_id, owner_id) VALUES (%s, %s, %s)$q$,
               pg_temp.rid('재재요청'), pg_temp.uid('r@t.com'), pg_temp.uid('o@t.com')));
    PERFORM pg_temp.expect_error('DB Q-06 같은 쌍의 두 번째 active 공유는 23505',
        format($q$INSERT INTO shares (share_request_id, requester_id, owner_id) VALUES (%s, %s, %s)$q$,
               pg_temp.rid('승인2'), pg_temp.uid('r@t.com'), pg_temp.uid('o@t.com')),
        '23505', 'uq_shares_requester_id_owner_id');
    PERFORM pg_temp.expect_error('DB Q-06 같은 요청으로 공유 두 개는 23505',
        format($q$INSERT INTO shares (share_request_id, requester_id, owner_id, status, ended_at) VALUES (%s, %s, %s, 'ended', now())$q$,
               pg_temp.rid('재재요청'), pg_temp.uid('r@t.com'), pg_temp.uid('o@t.com')),
        '23505', 'uq_shares_share_request_id');
    PERFORM pg_temp.expect_error('DB Q-06 ck_shares_ended_at: ended인데 ended_at 없음은 23514',
        format($q$UPDATE shares SET status = 'ended' WHERE share_request_id = %s$q$, pg_temp.rid('재재요청')),
        '23514', 'ck_shares_ended_at');
    PERFORM pg_temp.expect_error('DB Q-06 ck_shares_ended_at: active인데 ended_at 있음은 23514',
        format($q$UPDATE shares SET ended_at = now() WHERE share_request_id = %s$q$, pg_temp.rid('재재요청')),
        '23514', 'ck_shares_ended_at');
    PERFORM pg_temp.expect_error('DB Q-06 상태 열거 밖 값(paused)은 23514',
        format($q$UPDATE shares SET status = 'paused' WHERE share_request_id = %s$q$, pg_temp.rid('재재요청')),
        '23514', 'ck_shares_status');
    PERFORM pg_temp.expect_error('DB D-11 요청과 당사자(요청자)가 다른 공유는 23503',
        format($q$INSERT INTO shares (share_request_id, requester_id, owner_id) VALUES (%s, %s, %s)$q$,
               pg_temp.rid('승인3'), pg_temp.uid('x@t.com'), pg_temp.uid('o@t.com')),
        '23503', 'fk_shares_share_request_id_requester_id_owner_id');
    PERFORM pg_temp.expect_error('DB D-11 요청과 당사자(소유자)가 뒤바뀐 공유는 23503',
        format($q$INSERT INTO shares (share_request_id, requester_id, owner_id) VALUES (%s, %s, %s)$q$,
               pg_temp.rid('승인3'), pg_temp.uid('o@t.com'), pg_temp.uid('r@t.com')),
        '23503', 'fk_shares_share_request_id_requester_id_owner_id');
    PERFORM pg_temp.expect_ok('DB D-7 기존 공유를 ended(ended_at 포함)로 종료',
        format($q$UPDATE shares SET status = 'ended', ended_at = now() WHERE share_request_id = %s$q$, pg_temp.rid('재재요청')));
    PERFORM pg_temp.expect_ok('DB D-7 ended 뒤 같은 쌍의 새 active 공유 허용',
        format($q$INSERT INTO shares (share_request_id, requester_id, owner_id) VALUES (%s, %s, %s)$q$,
               pg_temp.rid('승인2'), pg_temp.uid('r@t.com'), pg_temp.uid('o@t.com')));
END $$;

-- DB Q-12 공유 카테고리 --------------------------------------------------
CREATE FUNCTION pg_temp.active_share() RETURNS bigint
LANGUAGE sql AS $$ SELECT id FROM shares WHERE share_request_id = pg_temp.rid('승인2') $$;

DO $$ BEGIN
    PERFORM pg_temp.expect_ok('DB Q-12 소유자의 카테고리를 공유 카테고리로 INSERT 허용',
        format($q$INSERT INTO shared_categories (share_id, category_id, owner_id) VALUES (%s, %s, %s)$q$,
               pg_temp.active_share(), pg_temp.cid('o@t.com', '여행'), pg_temp.uid('o@t.com')));
    PERFORM pg_temp.expect_error('DB Q-12 같은 (공유, 카테고리) 중복은 23505',
        format($q$INSERT INTO shared_categories (share_id, category_id, owner_id) VALUES (%s, %s, %s)$q$,
               pg_temp.active_share(), pg_temp.cid('o@t.com', '여행'), pg_temp.uid('o@t.com')),
        '23505', 'uq_shared_categories_share_id_category_id');
    PERFORM pg_temp.expect_error('DB Q-12 다른 사용자의 카테고리(owner_id는 공유 소유자)는 23503',
        format($q$INSERT INTO shared_categories (share_id, category_id, owner_id) VALUES (%s, %s, %s)$q$,
               pg_temp.active_share(), pg_temp.cid('x@t.com', '기본'), pg_temp.uid('o@t.com')),
        '23503', 'fk_shared_categories_category_id_owner_id');
    PERFORM pg_temp.expect_error('DB Q-12 다른 사용자의 카테고리(owner_id를 카테고리 소유자로)는 23503',
        format($q$INSERT INTO shared_categories (share_id, category_id, owner_id) VALUES (%s, %s, %s)$q$,
               pg_temp.active_share(), pg_temp.cid('x@t.com', '기본'), pg_temp.uid('x@t.com')),
        '23503', 'fk_shared_categories_share_id_owner_id');
    PERFORM pg_temp.expect_error('DB Q-12 요청자 자신의 카테고리를 공유 카테고리로 넣으면 23503',
        format($q$INSERT INTO shared_categories (share_id, category_id, owner_id) VALUES (%s, %s, %s)$q$,
               pg_temp.active_share(), pg_temp.cid('r@t.com', '기본'), pg_temp.uid('o@t.com')),
        '23503', 'fk_shared_categories_category_id_owner_id');
    PERFORM pg_temp.expect_error('DB Q-12 공유 카테고리 행이 남은 카테고리 DELETE는 23503 (D-6)',
        format($q$DELETE FROM categories WHERE id = %s$q$, pg_temp.cid('o@t.com', '여행')),
        '23503', 'fk_shared_categories_category_id_owner_id');
    PERFORM pg_temp.expect_ok('DB Q-12 공유 카테고리 행 DELETE',
        format($q$DELETE FROM shared_categories WHERE category_id = %s$q$, pg_temp.cid('o@t.com', '여행')));
    PERFORM pg_temp.expect_ok('DB Q-12 공유 카테고리 행을 지운 뒤 카테고리 DELETE 허용',
        format($q$DELETE FROM categories WHERE id = %s$q$, pg_temp.cid('o@t.com', '여행')));
END $$;

-- 제안 인덱스 4개 ------------------------------------------------------
DO $$
DECLARE
    v_name text;
BEGIN
    FOREACH v_name IN ARRAY ARRAY['ix_share_requests_requester_id', 'ix_share_requests_owner_id_status',
                                  'ix_shares_owner_id_status', 'ix_shared_categories_category_id'] LOOP
        PERFORM pg_temp.expect_true('DB 제안 인덱스 ' || v_name || '가 pg_indexes에 있음',
            EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = v_name),
            (SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND indexname = v_name));
    END LOOP;
END $$;

-- DB-07 DB FR-13-3 자기 요청 거부 CHECK(Q-19) ------------------------------
DO $$ BEGIN
    PERFORM pg_temp.expect_true('DB FR-13-3 ck_share_requests_not_self 제약이 마이그레이션에 포함됨',
        EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_share_requests_not_self'
                AND conrelid = 'share_requests'::regclass AND contype = 'c'),
        (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'ck_share_requests_not_self'));
    PERFORM pg_temp.expect_error('DB FR-13-3 자기에게 보내는 요청 INSERT는 23514',
        pg_temp.req_sql('x@t.com', 'x@t.com', $v$'자기 요청'$v$, 'pending'), '23514', 'ck_share_requests_not_self');
END $$;

DO $$ BEGIN PERFORM pg_temp.summary('share.constraints.sql'); END $$;
ROLLBACK;
