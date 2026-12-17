-- DB 제약 검증 공용 헬퍼 (DB-04~DB-07, (제안) 방식)
-- 각 검증 파일이 BEGIN 직후 \ir 로 포함한다. 함수는 pg_temp에 만들어 트랜잭션 ROLLBACK과 세션 종료 때 사라진다.
-- 결과는 'PASS | 이름 | 상세' 또는 'FAIL | 이름 | 상세' 형식의 NOTICE로 출력한다.

SET LOCAL client_min_messages = notice;

-- 테스트 DB 보호: 이름이 _test로 끝나지 않으면 즉시 중단한다(PR-28)
DO $$
BEGIN
    IF current_database() !~ '_test$' THEN
        RAISE EXCEPTION '거부: 데이터베이스 %의 이름이 _test로 끝나지 않습니다', current_database();
    END IF;
END $$;

CREATE TEMP TABLE _db_check_results (label text NOT NULL, ok boolean NOT NULL) ON COMMIT DROP;

CREATE FUNCTION pg_temp.report(p_label text, p_ok boolean, p_detail text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO _db_check_results VALUES (p_label, p_ok);
    RAISE NOTICE '% | % | %', CASE WHEN p_ok THEN 'PASS' ELSE 'FAIL' END, p_label, coalesce(p_detail, '');
END $$;

-- p_sql이 SQLSTATE p_state(그리고 p_constraint가 있으면 그 제약 이름)로 실패해야 PASS.
-- 성공해 버린 경우에도 변경은 하위 트랜잭션과 함께 되돌린다.
CREATE FUNCTION pg_temp.expect_error(p_label text, p_sql text, p_state text, p_constraint text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    v_con text;
BEGIN
    BEGIN
        EXECUTE p_sql;
        RAISE EXCEPTION 'no error' USING ERRCODE = 'TCNOE';
    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_con = CONSTRAINT_NAME;
        IF SQLSTATE = 'TCNOE' THEN
            PERFORM pg_temp.report(p_label, false, format('기대 %s, 실제: 오류 없이 성공', p_state));
        ELSIF SQLSTATE = p_state AND (p_constraint IS NULL OR v_con = p_constraint) THEN
            PERFORM pg_temp.report(p_label, true, format('SQLSTATE %s %s', SQLSTATE, coalesce(nullif(v_con, ''), SQLERRM)));
        ELSE
            PERFORM pg_temp.report(p_label, false, format('기대 %s %s, 실제 %s %s: %s',
                p_state, coalesce(p_constraint, ''), SQLSTATE, coalesce(v_con, ''), SQLERRM));
        END IF;
    END;
END $$;

-- p_sql이 오류 없이 성공해야 PASS. 성공한 변경은 남아 이후 검증의 준비 데이터가 된다.
CREATE FUNCTION pg_temp.expect_ok(p_label text, p_sql text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE p_sql;
    PERFORM pg_temp.report(p_label, true, '성공');
EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.report(p_label, false, format('기대: 성공, 실제 %s: %s', SQLSTATE, SQLERRM));
END $$;

-- 조건식 p_cond가 참이어야 PASS
CREATE FUNCTION pg_temp.expect_true(p_label text, p_cond boolean, p_detail text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_temp.report(p_label, coalesce(p_cond, false), p_detail);
END $$;

-- 파일 끝 요약. FAIL이 하나라도 있으면 예외로 끝내 psql 종료 코드가 0이 아니게 한다(ON_ERROR_STOP).
CREATE FUNCTION pg_temp.summary(p_file text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
    v_pass int;
    v_fail int;
BEGIN
    SELECT count(*) FILTER (WHERE ok), count(*) FILTER (WHERE NOT ok) INTO v_pass, v_fail FROM _db_check_results;
    RAISE NOTICE 'SUMMARY | % | PASS % | FAIL %', p_file, v_pass, v_fail;
    IF v_fail > 0 THEN
        RAISE EXCEPTION '% 검증 실패 %건', p_file, v_fail;
    END IF;
END $$;

-- 이메일로 사용자 id 찾기
CREATE FUNCTION pg_temp.uid(p_email text) RETURNS bigint
LANGUAGE sql AS $$ SELECT id FROM users WHERE email = p_email $$;

-- 소유자 이메일과 이름으로 카테고리 id 찾기
CREATE FUNCTION pg_temp.cid(p_email text, p_name text) RETURNS bigint
LANGUAGE sql AS $$
    SELECT c.id FROM categories c JOIN users u ON u.id = c.owner_id WHERE u.email = p_email AND c.name = p_name
$$;
