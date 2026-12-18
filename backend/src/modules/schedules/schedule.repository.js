// schedules 저장소. SQL은 바인딩으로만 만든다 (PR-31)
const SELECT = `
  SELECT s.id, s.title, s.start_date AS "startDate", s.end_date AS "endDate",
         s.start_time AS "startTime", s.end_time AS "endTime",
         s.recurrence, s.recurrence_end_date AS "recurrenceEndDate", s.is_completed AS "isCompleted",
         s.owner_id AS "ownerId", u.email AS "ownerEmail",
         c.id AS "categoryId", c.name AS "categoryName", c.is_default AS "categoryIsDefault"
    FROM schedules s
    JOIN users u ON u.id = s.owner_id
    JOIN categories c ON c.id = s.category_id`;

export async function insertSchedule(db, ownerId, s) {
  const { rows } = await db.query(
    `INSERT INTO schedules (owner_id, category_id, title, start_date, end_date, start_time, end_time, recurrence, recurrence_end_date)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [ownerId, s.categoryId, s.title, s.startDate, s.endDate, s.startTime, s.endTime, s.recurrence, s.recurrenceEndDate],
  );
  return rows[0].id;
}

// 조회 가능한 카테고리(PR-11)의 일정만 돌려준다. 범위 밖이면 없는 것과 같다
export async function findScheduleInScope(db, scheduleId, visibleCategoryIds) {
  const { rows } = await db.query(`${SELECT} WHERE s.id = $1 AND s.category_id = ANY($2::bigint[])`, [scheduleId, visibleCategoryIds]);
  return rows[0] ?? null;
}

export async function listCompletedDates(db, scheduleId) {
  const { rows } = await db.query(
    'SELECT occurrence_start_date AS d FROM occurrence_completions WHERE schedule_id = $1', [scheduleId]);
  return new Set(rows.map((r) => r.d));
}

// 회차 완료 기록은 ON DELETE CASCADE로 함께 지워진다 (D-8)
export async function deleteSchedule(db, scheduleId, ownerId) { // 소유자 조건을 SQL에도 건다(심층 방어, 보안 점검 #12)
  const { rowCount } = await db.query('DELETE FROM schedules WHERE id = $1 AND owner_id = $2', [scheduleId, ownerId]);
  return rowCount > 0;
}

// 완료 여부(is_completed)는 이 경로로 바꾸지 않는다 (BE-14). 단 반복 일정이 되면 일정 전체의 완료 표시는 둘 수 없으므로(ck_schedules_completed_non_recurring)
// 해제한다. 반복으로 바꾸면 회차 완료 기록도 모두 지워지는 Q-16과 같은 취지다
export async function updateSchedule(db, scheduleId, s, ownerId) {
  await db.query(
    `UPDATE schedules SET category_id = $2, title = $3, start_date = $4, end_date = $5, start_time = $6,
            end_time = $7, recurrence = $8, recurrence_end_date = $9, updated_at = now(),
            is_completed = CASE WHEN $8 <> 'none' THEN false ELSE is_completed END
      WHERE id = $1 AND owner_id = $10`,
    [scheduleId, s.categoryId, s.title, s.startDate, s.endDate, s.startTime, s.endTime, s.recurrence, s.recurrenceEndDate, ownerId],
  );
}

// Q-16: 시작일자나 주기가 바뀌면 회차 완료 기록을 모두 지운다
export async function deleteCompletions(db, scheduleId) {
  const { rowCount } = await db.query('DELETE FROM occurrence_completions WHERE schedule_id = $1', [scheduleId]);
  return rowCount;
}

// BE-14: 비반복 일정의 완료 여부 (ST-01, ST-03)
export async function setCompleted(db, scheduleId, isCompleted, ownerId) {
  await db.query('UPDATE schedules SET is_completed = $2, updated_at = now() WHERE id = $1 AND owner_id = $3', [scheduleId, isCompleted, ownerId]);
}

// BE-14: 회차 완료 기록 (Q-02). 이미 있으면 그대로 둔다(멱등)
export async function insertCompletion(db, scheduleId, occurrenceStartDate) {
  await db.query(
    `INSERT INTO occurrence_completions (schedule_id, occurrence_start_date) VALUES ($1, $2)
     ON CONFLICT (schedule_id, occurrence_start_date) DO NOTHING`,
    [scheduleId, occurrenceStartDate],
  );
}

export async function deleteCompletion(db, scheduleId, occurrenceStartDate) {
  await db.query('DELETE FROM occurrence_completions WHERE schedule_id = $1 AND occurrence_start_date = $2',
    [scheduleId, occurrenceStartDate]);
}

// 여러 일정의 회차 완료 기록을 한 번에 읽는다. Map<scheduleId, Set<YYYY-MM-DD>>
export async function listCompletedDatesBySchedules(db, scheduleIds) {
  const map = new Map(scheduleIds.map((id) => [id, new Set()]));
  if (scheduleIds.length === 0) return map;
  const { rows } = await db.query(
    `SELECT schedule_id AS id, occurrence_start_date AS d FROM occurrence_completions
      WHERE schedule_id = ANY($1::bigint[])`, [scheduleIds]);
  for (const r of rows) map.get(r.id).add(r.d);
  return map;
}

// BE-17, BE-18: 선택된 카테고리(조회 범위와의 교집합, PR-11)의 일정. 기간이 있으면 SQL로 먼저 좁힌다 (PR-12)
// 반복 일정은 첫 회차가 기간 끝 이전에 시작하면 후보로 두고 회차 판정은 서비스가 rules로 한다
export async function listSchedulesInCategories(db, categoryIds, period = null) {
  if (categoryIds.length === 0) return [];
  const params = [categoryIds];
  let where = 's.category_id = ANY($1::bigint[])';
  if (period) {
    params.push(period.from, period.to);
    where += ` AND s.start_date <= $3 AND (s.recurrence <> 'none' OR s.end_date >= $2)
               AND (s.recurrence_end_date IS NULL OR s.recurrence_end_date >= $2::date - 366)`;
  }
  const { rows } = await db.query(`${SELECT} WHERE ${where} ORDER BY s.id`, params);
  return rows;
}

// BE-19: 드래그 이동. 일자·시간과 반복 종료일만 바꾼다 (BR-07, Q-03)
export async function updateScheduleDates(db, scheduleId, s, ownerId) {
  await db.query(
    `UPDATE schedules SET start_date = $2, end_date = $3, start_time = $4, end_time = $5,
            recurrence_end_date = $6, updated_at = now()
      WHERE id = $1 AND owner_id = $7`,
    [scheduleId, s.startDate, s.endDate, s.startTime, s.endTime, s.recurrenceEndDate, ownerId],
  );
}

// Q-16: 드래그 시 회차 완료 기록을 옮긴 날짜로 바꾼다. 같은 일수 이동 중 유일 제약 충돌을 피하려고 지우고 다시 넣는다
export async function replaceCompletions(db, scheduleId, dates) {
  await db.query('DELETE FROM occurrence_completions WHERE schedule_id = $1', [scheduleId]);
  if (dates.length === 0) return;
  await db.query(
    `INSERT INTO occurrence_completions (schedule_id, occurrence_start_date)
     SELECT $1, d FROM unnest($2::date[]) AS d`,
    [scheduleId, dates],
  );
}

// BE-15: 카테고리 삭제 전 속한 일정을 '기본'으로 옮긴다 (Q-08). 옮긴 일정 수를 돌려준다
export async function moveSchedulesToCategory(db, ownerId, fromCategoryId, toCategoryId) {
  const { rowCount } = await db.query(
    'UPDATE schedules SET category_id = $3, updated_at = now() WHERE owner_id = $1 AND category_id = $2',
    [ownerId, fromCategoryId, toCategoryId],
  );
  return rowCount;
}
