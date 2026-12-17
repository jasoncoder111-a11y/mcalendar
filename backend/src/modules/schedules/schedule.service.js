// 일정 유스케이스 (FR-04~FR-12, FR-18, FR-19, BR-03~BR-09)
import { AppError, badRequest, forbidden, notFound } from '../../common/errors.js';
import { findCategoryOwnedBy, findDefaultCategory, listCategoriesWithOwnerByIds } from '../categories/category.repository.js';
import { withTransaction } from '../../db/transaction.js';
import { findVisibleCategoryIds } from '../shares/share.repository.js';
import * as repo from './schedule.repository.js';
import { expandOccurrences, hasOccurrenceInPeriod, isOccurrenceStartDate } from './recurrence.rules.js';
import {
  canModifySchedule, compareOccurrences, compareSchedules, computeSeriesMove, findScheduleViolation, shiftCompletionDates,
  selectVisibleCategoryIds,
} from './schedule.rules.js';
import {
  dateStatus, hasOverdueOccurrence, isOccurrenceCompleted, listStatus, matchesStatusFilter, occurrenceStatus,
} from './status.rules.js';

// 규칙 위반 코드(PR-21)를 400 오류로 바꾼다
const VIOLATION_MESSAGES = {
  SCHEDULE_TIME_PAIR_REQUIRED: '시작시간과 종료시간은 둘 다 입력하거나 둘 다 비워야 합니다',
  SCHEDULE_END_BEFORE_START: '종료는 시작보다 빠를 수 없습니다',
  SCHEDULE_RECURRENCE_END_INVALID: '반복 종료일이 올바르지 않습니다',
  SCHEDULE_OCCURRENCE_TOO_LONG: '한 회차의 길이가 반복 주기보다 깁니다',
};
export const violationError = (code) => new AppError(400, code, VIOLATION_MESSAGES[code]);

const FOREIGN_KEY_VIOLATION = '23503';
const notFoundError = () => notFound('SCHEDULE_NOT_FOUND', '일정을 찾을 수 없습니다');
const forbiddenError = (verb) => forbidden('SCHEDULE_FORBIDDEN', `소유자만 ${verb}할 수 있습니다`); // BR-04
const confirmRequired = () => badRequest('SCHEDULE_RECURRENCE_CONFIRM_REQUIRED', '반복 일정은 전체 적용 확인이 필요합니다');
const categoryInvalid = () => badRequest('SCHEDULE_CATEGORY_INVALID', '사용할 수 없는 카테고리입니다');
const isRecurring = (row) => row.recurrence !== 'none';

export function createScheduleService({ pool, clock, logger }) {
  // 응답 모양 (허용 필드 목록). 상태는 서버가 계산한다 (PR-12)
  function present(row, userId, completedDates, today) {
    const recurring = isRecurring(row);
    return {
      id: row.id,
      title: row.title,
      startDate: row.startDate,
      endDate: row.endDate,
      startTime: row.startTime,
      endTime: row.endTime,
      recurrence: row.recurrence,
      recurrenceEndDate: row.recurrenceEndDate,
      category: { id: row.categoryId, name: row.categoryName, isDefault: row.categoryIsDefault },
      owner: { id: row.ownerId, email: row.ownerEmail },
      isOwn: row.ownerId === userId,
      isCompleted: row.isCompleted,
      status: listStatus(row, today, completedDates),
      // Q-02: 지난 미완료 회차 여부는 반복 일정에만 의미가 있다. 비반복 일정은 false
      hasOverdueOccurrence: recurring ? hasOverdueOccurrence(row, today, completedDates) : false,
    };
  }

  async function presentOne(row, userId) {
    const completedDates = isRecurring(row) ? await repo.listCompletedDates(pool, row.id) : new Set();
    return present(row, userId, completedDates, clock.today());
  }

  async function findInScope(userId, scheduleId) {
    const visible = await findVisibleCategoryIds(pool, userId);
    return repo.findScheduleInScope(pool, scheduleId, visible);
  }

  // 조회 범위 안(404) → 소유자(403) 순서로 판정한다 (PR-10 2단계, PR-32)
  async function findModifiable(userId, scheduleId, verb) {
    const row = await findInScope(userId, scheduleId);
    if (!row) throw notFoundError();
    if (!canModifySchedule(row, userId)) throw forbiddenError(verb);
    return row;
  }

  // 사용자·카테고리 선택과 조회 범위의 교집합 (PR-11, VR-01~VR-03). 목록과 캘린더가 같은 함수를 쓴다 (FR-09의 2번)
  async function selectCategoryIds(userId, selection) {
    const visibleIds = await findVisibleCategoryIds(pool, userId);
    const visible = await listCategoriesWithOwnerByIds(pool, visibleIds);
    return selectVisibleCategoryIds(visible, selection);
  }

  // 카테고리 미지정이면 '기본', 다른 사용자의 카테고리는 거부 (BR-03, PR-10)
  async function resolveCategoryId(userId, categoryId) {
    if (categoryId === null) return (await findDefaultCategory(pool, userId)).id;
    const category = await findCategoryOwnedBy(pool, userId, categoryId);
    if (!category) throw categoryInvalid();
    return category.id;
  }

  async function create(userId, input) {
    const violation = findScheduleViolation(input);
    if (violation) throw violationError(violation);
    const categoryId = await resolveCategoryId(userId, input.categoryId);
    let id;
    try {
      id = await repo.insertSchedule(pool, userId, { ...input, categoryId });
    } catch (err) {
      if (err.code === FOREIGN_KEY_VIOLATION) throw categoryInvalid(); // 동시에 삭제된 카테고리
      throw err;
    }
    logger.info('schedule.created', { userId, scheduleId: id, categoryId, recurrence: input.recurrence });
    return get(userId, id);
  }

  async function get(userId, scheduleId) {
    const row = await findInScope(userId, scheduleId);
    if (!row) throw notFoundError(); // 조회 범위 밖은 존재를 드러내지 않는다 (FR-05의 4번)
    return presentOne(row, userId);
  }

  // 소유자만, 반복 일정은 확인 후 전체에 적용 (Q-03, Q-16). 한 트랜잭션 (PR-13)
  async function update(userId, scheduleId, input, { confirmRecurrence }) {
    const row = await findModifiable(userId, scheduleId, '수정');
    const violation = findScheduleViolation(input);
    if (violation) throw violationError(violation);
    if (isRecurring(row) && !confirmRecurrence) throw confirmRequired();
    const categoryId = await resolveCategoryId(userId, input.categoryId);
    const resetCompletions = input.startDate !== row.startDate || input.recurrence !== row.recurrence;
    await withTransaction(pool, async (tx) => {
      await repo.updateSchedule(tx, scheduleId, { ...input, categoryId }, userId);
      if (resetCompletions) await repo.deleteCompletions(tx, scheduleId);
    });
    logger.info('schedule.updated', { userId, scheduleId, recurrence: input.recurrence, completionsReset: resetCompletions });
    return get(userId, scheduleId);
  }

  async function remove(userId, scheduleId, { confirmRecurrence }) {
    const row = await findModifiable(userId, scheduleId, '삭제'); // 공유받은 일정 (FR-05의 3번)
    if (isRecurring(row) && !confirmRecurrence) throw confirmRequired();
    await repo.deleteSchedule(pool, scheduleId, userId);
    logger.info('schedule.deleted', { userId, scheduleId, recurrence: row.recurrence });
  }

  // BE-14 FR-06의 2~3번: 비반복 일정의 완료 지정·해제. 반복 일정은 회차 경로를 쓴다 (Q-02). 멱등
  async function setCompletion(userId, scheduleId, isCompleted) {
    const row = await findModifiable(userId, scheduleId, '완료 처리');
    if (isRecurring(row)) throw badRequest('SCHEDULE_RECURRING', '반복 일정은 회차별로 완료합니다');
    await repo.setCompleted(pool, scheduleId, isCompleted, userId);
    logger.info(isCompleted ? 'schedule.completed' : 'schedule.uncompleted', { userId, scheduleId });
    return get(userId, scheduleId);
  }

  // BE-14 FR-19의 3번: 반복 일정 한 회차의 완료 지정·해제. 다른 회차는 바뀌지 않는다 (Q-02). 멱등
  async function setOccurrenceCompletion(userId, scheduleId, occurrenceStartDate, isCompleted) {
    const row = await findModifiable(userId, scheduleId, '완료 처리');
    if (!isRecurring(row)) throw badRequest('SCHEDULE_NOT_RECURRING', '반복 일정이 아닙니다');
    if (!isOccurrenceStartDate(row, occurrenceStartDate)) {
      throw badRequest('SCHEDULE_NOT_OCCURRENCE', '해당 날짜는 이 일정의 회차가 아닙니다');
    }
    if (isCompleted) await repo.insertCompletion(pool, scheduleId, occurrenceStartDate);
    else await repo.deleteCompletion(pool, scheduleId, occurrenceStartDate);
    logger.info(isCompleted ? 'schedule.occurrence.completed' : 'schedule.occurrence.uncompleted',
      { userId, scheduleId, occurrenceStartDate });
    const occurrence = expandOccurrences(row, occurrenceStartDate, occurrenceStartDate)
      .find((o) => o.startDate === occurrenceStartDate);
    return {
      scheduleId,
      occurrenceStartDate,
      isCompleted,
      status: isCompleted ? 'completed' : dateStatus(occurrence, clock.today()),
    };
  }

  // BE-17 FR-07, FR-08, FR-19의 1·2·4번: 목록. SQL로 범위와 카테고리를 좁힌 뒤 rules로 거르고 정렬한다 (PR-12)
  async function list(userId, { ownerIds, categoryIds, statuses, period, sort }) {
    const selected = await selectCategoryIds(userId, { ownerIds, categoryIds });
    const rows = await repo.listSchedulesInCategories(pool, selected, period);
    const completions = await repo.listCompletedDatesBySchedules(pool, rows.filter(isRecurring).map((r) => r.id));
    const today = clock.today();
    const result = rows
      .filter((r) => !period || hasOccurrenceInPeriod(r, period.from, period.to)) // VR-06, VR-07
      .filter((r) => matchesStatusFilter(r, today, completions.get(r.id), statuses)) // VR-04, VR-05, Q-02
      .sort(compareSchedules(sort)) // VR-08, Q-09
      .map((r) => present(r, userId, completions.get(r.id) ?? new Set(), today));
    logger.info('schedule.listed', {
      userId, selectedCategoryCount: selected.length, resultCount: result.length, statusCount: statuses.length, hasPeriod: Boolean(period), sort,
    });
    return result;
  }

  // BE-18 FR-09, FR-10의 2번, FR-11의 1번, FR-19의 1·3번: 캘린더 회차 전개 (VR-10, Q-04, Q-17)
  async function listOccurrences(userId, { ownerIds, categoryIds, period }) {
    const selected = await selectCategoryIds(userId, { ownerIds, categoryIds });
    const rows = await repo.listSchedulesInCategories(pool, selected, period);
    const completions = await repo.listCompletedDatesBySchedules(pool, rows.filter(isRecurring).map((r) => r.id));
    const today = clock.today();
    const items = rows.flatMap((row) => {
      const done = completions.get(row.id) ?? new Set();
      return expandOccurrences(row, period.from, period.to).map((occurrence) => ({
        scheduleId: row.id,
        occurrenceStartDate: occurrence.startDate,
        occurrenceEndDate: occurrence.endDate,
        title: row.title,
        startTime: row.startTime,
        endTime: row.endTime,
        recurrence: row.recurrence,
        category: { id: row.categoryId, name: row.categoryName, isDefault: row.categoryIsDefault },
        owner: { id: row.ownerId, email: row.ownerEmail },
        isOwn: row.ownerId === userId, // VR-11: 색상값이 아닌 소유 구분만 준다 (PR-03)
        isCompleted: isOccurrenceCompleted(row, occurrence, done),
        status: occurrenceStatus(row, occurrence, today, done),
      }));
    });
    items.sort(compareOccurrences);
    logger.info('schedule.occurrences.listed', {
      userId, from: period.from, to: period.to, selectedCategoryCount: selected.length, scheduleCount: rows.length, occurrenceCount: items.length,
    });
    return items;
  }

  // BE-19 FR-12, BR-07, Q-03, Q-16: 드래그 이동. 길이를 유지하고 반복 일정은 모든 회차와 완료 기록을 같은 일수만큼 옮긴다
  async function move(userId, scheduleId, input, { confirmRecurrence }) {
    const row = await findModifiable(userId, scheduleId, '이동'); // FR-12의 3번
    const fromDate = input.fromOccurrenceStartDate ?? row.startDate;
    const isFromValid = isRecurring(row) ? isOccurrenceStartDate(row, fromDate) : fromDate === row.startDate;
    if (!isFromValid) throw badRequest('SCHEDULE_NOT_OCCURRENCE', '끌어 온 날짜가 이 일정의 회차가 아닙니다');
    if (input.toStartTime !== null && row.startTime === null) {
      throw badRequest('SCHEDULE_MOVE_TIME_NOT_ALLOWED', '종일 일정은 시간으로 옮길 수 없습니다');
    }
    const moved = computeSeriesMove(row, fromDate, { startDate: input.toStartDate, startTime: input.toStartTime ?? undefined });
    const next = { ...row, ...moved };
    const violation = findScheduleViolation(next);
    if (violation) throw violationError(violation); // FR-12의 5번: 이동 결과가 BR-06, FR-18의 2번을 어기면 400
    if (isRecurring(row) && !confirmRecurrence) throw confirmRequired(); // Q-03
    let completionsMoved = 0;
    await withTransaction(pool, async (tx) => {
      await repo.updateScheduleDates(tx, scheduleId, next, userId);
      if (isRecurring(row) && moved.dayDelta !== 0) {
        const dates = shiftCompletionDates(next, await repo.listCompletedDates(tx, scheduleId), moved.dayDelta);
        await repo.replaceCompletions(tx, scheduleId, dates);
        completionsMoved = dates.length;
      }
    });
    logger.info('schedule.moved', { userId, scheduleId, recurrence: row.recurrence, dayDelta: moved.dayDelta, timeChanged: input.toStartTime !== null, completionsMoved });
    return get(userId, scheduleId);
  }

  return {
    create, get, update, remove, list, listOccurrences, move,
    complete: (userId, id) => setCompletion(userId, id, true),
    uncomplete: (userId, id) => setCompletion(userId, id, false),
    completeOccurrence: (userId, id, date) => setOccurrenceCompletion(userId, id, date, true),
    uncompleteOccurrence: (userId, id, date) => setOccurrenceCompletion(userId, id, date, false),
  };
}
