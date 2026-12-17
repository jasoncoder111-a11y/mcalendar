-- DB-05 카테고리·일정 제약과 트리거 검증: categories, 기본 카테고리 보호 트리거, schedules, occurrence_completions
-- 근거: BR-02, BR-03, BR-05, BR-06, BR-08, Q-02, Q-04, Q-08, Q-17, FR-02의 2번, FR-03의 3번, FR-04의 3~4번,
--       D-2, D-5, D-8, D-12. 길이 상한(카테고리 30자, 제목 100자)은 7-erd.md의 (제안)이며 현재 스키마대로 검증한다.
-- 실행(테스트 DB만): psql "$TEST_DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -f tests/db/schedule.constraints.sql
--   또는 backend/에서 npm run test:db. 모든 변경은 마지막에 ROLLBACK한다.

BEGIN;
\ir _helpers.sql

-- 준비 데이터
INSERT INTO users (email, password_hash) VALUES ('a@t.com', 'h'), ('b@t.com', 'h');
INSERT INTO categories (owner_id, name, is_default) VALUES
    (pg_temp.uid('a@t.com'), '기본', true),
    (pg_temp.uid('a@t.com'), '업무', false),
    (pg_temp.uid('b@t.com'), '기본', true);

-- DB FR-02-2 카테고리 이름 유일(소유자별) ----------------------------------
DO $$ BEGIN
    PERFORM pg_temp.expect_error('DB FR-02-2 같은 소유자의 같은 이름은 23505',
        format($q$INSERT INTO categories (owner_id, name) VALUES (%s, '업무')$q$, pg_temp.uid('a@t.com')),
        '23505', 'uq_categories_owner_id_name');
    PERFORM pg_temp.expect_ok('DB FR-02-2 다른 소유자의 같은 이름은 허용',
        format($q$INSERT INTO categories (owner_id, name) VALUES (%s, '업무')$q$, pg_temp.uid('b@t.com')));
    -- 길이 상한 (제안) 1~30자
    PERFORM pg_temp.expect_error('DB 카테고리 이름 0자는 23514 (제안 길이 상한)',
        format($q$INSERT INTO categories (owner_id, name) VALUES (%s, '')$q$, pg_temp.uid('a@t.com')),
        '23514', 'ck_categories_name_length');
    PERFORM pg_temp.expect_error('DB 카테고리 이름 31자는 23514 (제안 길이 상한)',
        format($q$INSERT INTO categories (owner_id, name) VALUES (%s, repeat('가', 31))$q$, pg_temp.uid('a@t.com')),
        '23514', 'ck_categories_name_length');
    PERFORM pg_temp.expect_ok('DB 카테고리 이름 30자는 허용',
        format($q$INSERT INTO categories (owner_id, name) VALUES (%s, repeat('가', 30))$q$, pg_temp.uid('a@t.com')));
    PERFORM pg_temp.expect_error('DB 없는 사용자의 카테고리는 23503',
        $q$INSERT INTO categories (owner_id, name) VALUES (-1, 'x')$q$, '23503', 'fk_categories_owner_id');
END $$;

-- DB FR-03-3 '기본' 카테고리 보호 ---------------------------------------
DO $$ BEGIN
    PERFORM pg_temp.expect_error('DB FR-03-3 기본 카테고리 DELETE는 트리거 23000',
        format($q$DELETE FROM categories WHERE id = %s$q$, pg_temp.cid('a@t.com', '기본')), '23000');
    PERFORM pg_temp.expect_error('DB FR-03-3 기본 카테고리 이름 변경은 트리거 23000',
        format($q$UPDATE categories SET name = '기본2' WHERE id = %s$q$, pg_temp.cid('a@t.com', '기본')), '23000');
    PERFORM pg_temp.expect_error('DB FR-03-3 기본 카테고리 is_default 해제는 트리거 23000',
        format($q$UPDATE categories SET is_default = false WHERE id = %s$q$, pg_temp.cid('a@t.com', '기본')), '23000');
    PERFORM pg_temp.expect_error('DB FR-03-3 기본 카테고리 소유자 변경은 트리거 23000',
        format($q$UPDATE categories SET owner_id = %s WHERE id = %s$q$,
               pg_temp.uid('b@t.com'), pg_temp.cid('a@t.com', '기본')), '23000');
    PERFORM pg_temp.expect_error('DB FR-03-3 사용자당 두 번째 기본 카테고리는 23505',
        format($q$INSERT INTO categories (owner_id, name, is_default) VALUES (%s, '기본', true)$q$, pg_temp.uid('a@t.com')),
        '23505');
    PERFORM pg_temp.expect_error('DB BR-03 is_default=true인데 이름이 기본이 아니면 23514',
        format($q$INSERT INTO categories (owner_id, name, is_default) VALUES (%s, '다른기본', true)$q$, pg_temp.uid('a@t.com')),
        '23514', 'ck_categories_default_name');
    PERFORM pg_temp.expect_ok('DB 일반 카테고리 이름 변경은 트리거가 막지 않음',
        format($q$UPDATE categories SET name = '업무2' WHERE id = %s$q$, pg_temp.cid('b@t.com', '업무')));
    PERFORM pg_temp.expect_ok('DB 일반 카테고리 DELETE는 트리거가 막지 않음',
        format($q$DELETE FROM categories WHERE id = %s$q$, pg_temp.cid('b@t.com', '업무2')));
END $$;

-- schedules: 시간 쌍, 종료 시점 -----------------------------------------
DO $$
DECLARE
    v_ins text := format(
        $q$INSERT INTO schedules (owner_id, category_id, title, start_date, end_date, start_time, end_time,
                                  recurrence, recurrence_end_date, is_completed)
           VALUES (%s, %s, %%s)$q$, pg_temp.uid('a@t.com'), pg_temp.cid('a@t.com', '업무'));
BEGIN
    PERFORM pg_temp.expect_error('DB FR-04-3 시작시간만 넣으면 23514',
        format(v_ins, $v$'t', '2026-12-16', '2026-12-16', '10:00', NULL, 'none', NULL, false$v$),
        '23514', 'ck_schedules_time_pair');
    PERFORM pg_temp.expect_error('DB FR-04-3 종료시간만 넣으면 23514',
        format(v_ins, $v$'t', '2026-12-16', '2026-12-16', NULL, '10:00', 'none', NULL, false$v$),
        '23514', 'ck_schedules_time_pair');
    PERFORM pg_temp.expect_error('DB FR-04-4 종료일자가 시작일자보다 빠르면 23514',
        format(v_ins, $v$'t', '2026-12-16', '2026-12-15', NULL, NULL, 'none', NULL, false$v$),
        '23514', 'ck_schedules_end_not_before_start');
    PERFORM pg_temp.expect_error('DB FR-04-4 같은 날 종료시간이 시작시간보다 빠르면 23514',
        format(v_ins, $v$'t', '2026-12-16', '2026-12-16', '10:00', '09:59', 'none', NULL, false$v$),
        '23514', 'ck_schedules_end_not_before_start');
    PERFORM pg_temp.expect_ok('DB FR-04-4 같은 날 10:00~10:00은 허용',
        format(v_ins, $v$'같은시각', '2026-12-16', '2026-12-16', '10:00', '10:00', 'none', NULL, false$v$));
    PERFORM pg_temp.expect_ok('DB FR-04-4 다음 날 종료면 종료시간이 더 빨라도 허용',
        format(v_ins, $v$'밤샘', '2026-12-16', '2026-12-17', '22:00', '02:00', 'none', NULL, false$v$));
    PERFORM pg_temp.expect_ok('DB BR-05 시간 없는 종일 일정 허용',
        format(v_ins, $v$'종일', '2026-12-16', '2026-12-16', NULL, NULL, 'none', NULL, false$v$));
    -- 제목 길이 (제안) 1~100자
    PERFORM pg_temp.expect_error('DB 제목 0자는 23514 (제안 길이 상한)',
        format(v_ins, $v$'', '2026-12-16', '2026-12-16', NULL, NULL, 'none', NULL, false$v$),
        '23514', 'ck_schedules_title_length');
    PERFORM pg_temp.expect_error('DB 제목 101자는 23514 (제안 길이 상한)',
        format(v_ins, $v$repeat('가', 101), '2026-12-16', '2026-12-16', NULL, NULL, 'none', NULL, false$v$),
        '23514', 'ck_schedules_title_length');
    PERFORM pg_temp.expect_ok('DB 제목 100자는 허용',
        format(v_ins, $v$repeat('가', 100), '2026-12-16', '2026-12-16', NULL, NULL, 'none', NULL, false$v$));

    -- DB BR-08 반복 ------------------------------------------------------
    PERFORM pg_temp.expect_error('DB BR-08 열거 밖 recurrence(hourly)는 23514',
        format(v_ins, $v$'t', '2026-12-16', '2026-12-16', NULL, NULL, 'hourly', NULL, false$v$),
        '23514', 'ck_schedules_recurrence');
    PERFORM pg_temp.expect_error('DB BR-08 none과 반복 종료일 조합은 23514',
        format(v_ins, $v$'t', '2026-12-16', '2026-12-16', NULL, NULL, 'none', '2026-12-31', false$v$),
        '23514', 'ck_schedules_recurrence_end_date');
    PERFORM pg_temp.expect_error('DB BR-08 반복 종료일이 시작일자보다 빠르면 23514 (D-12, Q-17)',
        format(v_ins, $v$'t', '2026-12-16', '2026-12-16', NULL, NULL, 'weekly', '2026-12-15', false$v$),
        '23514', 'ck_schedules_recurrence_end_after_start');
    PERFORM pg_temp.expect_ok('DB BR-08 반복 종료일 = 시작일자는 허용 (D-12 경계)',
        format(v_ins, $v$'경계', '2026-12-16', '2026-12-16', NULL, NULL, 'weekly', '2026-12-16', false$v$));
    PERFORM pg_temp.expect_error('DB BR-08 반복 일정의 is_completed=true는 23514',
        format(v_ins, $v$'t', '2026-12-16', '2026-12-16', NULL, NULL, 'daily', NULL, true$v$),
        '23514', 'ck_schedules_completed_non_recurring');
    PERFORM pg_temp.expect_ok('DB BR-08 비반복 일정의 is_completed=true는 허용',
        format(v_ins, $v$'완료', '2026-12-16', '2026-12-16', NULL, NULL, 'none', NULL, true$v$));
    PERFORM pg_temp.expect_ok('DB Q-04 무기한 반복(종료일 NULL) 허용',
        format(v_ins, $v$'매일반복', '2026-12-01', '2026-12-01', '09:00', '10:00', 'daily', NULL, false$v$));
END $$;

-- DB D-5 일정 소유자 = 카테고리 소유자, 일정 있는 카테고리 삭제 거부 ---------
DO $$ BEGIN
    PERFORM pg_temp.expect_error('DB D-5 다른 사용자의 카테고리로 일정 INSERT는 23503',
        format($q$INSERT INTO schedules (owner_id, category_id, title, start_date, end_date)
                  VALUES (%s, %s, 't', '2026-12-16', '2026-12-16')$q$,
               pg_temp.uid('a@t.com'), pg_temp.cid('b@t.com', '기본')),
        '23503', 'fk_schedules_category_id_owner_id');
    PERFORM pg_temp.expect_error('DB D-5 일정을 다른 사용자의 카테고리로 UPDATE는 23503',
        format($q$UPDATE schedules SET category_id = %s WHERE title = '종일'$q$, pg_temp.cid('b@t.com', '기본')),
        '23503', 'fk_schedules_category_id_owner_id');
    PERFORM pg_temp.expect_error('DB D-5 일정이 있는 카테고리 DELETE는 23503',
        format($q$DELETE FROM categories WHERE id = %s$q$, pg_temp.cid('a@t.com', '업무')),
        '23503', 'fk_schedules_category_id_owner_id');
END $$;

-- DB Q-02 회차 완료 유일, 일정 삭제 시 함께 삭제(D-8) -----------------------
DO $$
DECLARE
    v_sid bigint := (SELECT id FROM schedules WHERE title = '매일반복');
BEGIN
    PERFORM pg_temp.expect_ok('DB Q-02 회차 완료 INSERT 허용',
        format($q$INSERT INTO occurrence_completions (schedule_id, occurrence_start_date) VALUES (%s, '2026-12-02'), (%s, '2026-12-03')$q$, v_sid, v_sid));
    PERFORM pg_temp.expect_error('DB Q-02 같은 (일정, 날짜) 회차 완료 중복은 23505',
        format($q$INSERT INTO occurrence_completions (schedule_id, occurrence_start_date) VALUES (%s, '2026-12-02')$q$, v_sid),
        '23505', 'uq_occurrence_completions_schedule_id_occurrence_start_date');
    PERFORM pg_temp.expect_error('DB Q-02 없는 일정의 회차 완료는 23503',
        $q$INSERT INTO occurrence_completions (schedule_id, occurrence_start_date) VALUES (-1, '2026-12-02')$q$,
        '23503', 'fk_occurrence_completions_schedule_id');
    PERFORM pg_temp.expect_ok('DB D-8 회차 완료가 있는 일정 DELETE 허용',
        format($q$DELETE FROM schedules WHERE id = %s$q$, v_sid));
    PERFORM pg_temp.expect_true('DB D-8 일정 삭제 시 회차 완료 2행이 함께 삭제(CASCADE)',
        (SELECT count(*) FROM occurrence_completions WHERE schedule_id = v_sid) = 0);
END $$;

DO $$ BEGIN PERFORM pg_temp.summary('schedule.constraints.sql'); END $$;
ROLLBACK;
