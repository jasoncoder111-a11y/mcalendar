// 요청 형식 검증 (PR-31). 정의하지 않은 필드는 버리고 소유자는 받지 않는다 (PR-10)
import { badRequest, notFound } from '../../common/errors.js';
import { RECURRENCES, daysBetween } from './recurrence.rules.js';
import { SORT_KEYS } from './schedule.rules.js';
import { STATUSES } from './status.rules.js';

export const TITLE_MAX_LENGTH = 100; // (제안) ck_schedules_title_length와 같은 값
const invalid = (message) => badRequest('REQUEST_VALIDATION_FAILED', message);
const isNil = (v) => v === undefined || v === null;

function isRealDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !inRange(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}
// BR-05 (제안): 일자 범위. 범위 밖 일자로 반복 회차 계산이 폭주하는 것을 막는다 (보안 점검 #1)
export const DATE_MIN = '1900-01-01';
export const DATE_MAX = '2100-12-31';
const inRange = (value) => value >= DATE_MIN && value <= DATE_MAX;
const isTime = (value) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export function validateScheduleInput(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw invalid('요청 본문이 올바르지 않습니다');
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (title.length < 1 || [...title].length > TITLE_MAX_LENGTH) throw invalid(`제목은 1~${TITLE_MAX_LENGTH}자여야 합니다`);
  if (!isRealDate(body.startDate) || !isRealDate(body.endDate)) throw invalid('일자는 YYYY-MM-DD 형식이어야 합니다');
  for (const key of ['startTime', 'endTime']) {
    if (!isNil(body[key]) && !isTime(body[key])) throw invalid('시간은 HH:mm 형식이어야 합니다');
  }
  const recurrence = body.recurrence ?? 'none';
  if (!RECURRENCES.includes(recurrence)) throw invalid('반복 주기가 올바르지 않습니다');
  if (!isNil(body.recurrenceEndDate) && !isRealDate(body.recurrenceEndDate)) throw invalid('반복 종료일 형식이 올바르지 않습니다');
  if (!isNil(body.categoryId) && !(Number.isSafeInteger(body.categoryId) && body.categoryId > 0)) throw invalid('categoryId가 올바르지 않습니다');
  return {
    title,
    startDate: body.startDate,
    endDate: body.endDate,
    startTime: body.startTime ?? null,
    endTime: body.endTime ?? null,
    recurrence,
    recurrenceEndDate: body.recurrenceEndDate ?? null,
    categoryId: body.categoryId ?? null,
  };
}

// 숫자가 아닌 id는 존재하지 않는 일정으로 본다
export function parseScheduleId(raw) {
  if (!/^[1-9]\d{0,14}$/.test(raw)) throw notFound('SCHEDULE_NOT_FOUND', '일정을 찾을 수 없습니다');
  return Number(raw);
}

// 회차 시작일자 경로 값. 형식이 틀리면 400 (D-3)
export function parseOccurrenceDate(raw) {
  if (!isRealDate(raw)) throw invalid('회차 시작일자는 YYYY-MM-DD 형식이어야 합니다');
  return raw;
}

// 쉼표로 구분한 id 목록 (VR-01~VR-03). 생략은 undefined(조건 없음), 빈 값은 [](결과 없음)
const ID = /^[1-9]\d{0,14}$/;
export function parseIdList(raw, name) {
  if (raw === undefined) return undefined;
  const text = Array.isArray(raw) ? raw.join(',') : raw;
  if (typeof text !== 'string') throw invalid(`${name} 형식이 올바르지 않습니다`);
  if (text.trim() === '') return [];
  const parts = text.split(',').map((p) => p.trim());
  if (!parts.every((p) => ID.test(p))) throw invalid(`${name}는 쉼표로 구분한 양의 정수여야 합니다`);
  return parts.map(Number);
}

function parseStatuses(raw) {
  if (raw === undefined) return [];
  const text = Array.isArray(raw) ? raw.join(',') : raw;
  if (typeof text !== 'string') throw invalid('statuses 형식이 올바르지 않습니다');
  if (text.trim() === '') return []; // G-05 (제안): 미선택은 조건 없음
  const values = [...new Set(text.split(',').map((p) => p.trim()))];
  if (!values.every((v) => STATUSES.includes(v))) throw invalid('statuses 값이 올바르지 않습니다');
  return values;
}

const single = (raw, name) => {
  if (raw !== undefined && typeof raw !== 'string') throw invalid(`${name}는 한 번만 줄 수 있습니다`);
  return raw;
};

// 기간 [from, to] (VR-06). required가 아니면 둘 다 생략할 수 있다
function parsePeriod(query, { required }) {
  const from = single(query.from, 'from');
  const to = single(query.to, 'to');
  if (from === undefined && to === undefined && !required) return null;
  if (!isRealDate(from) || !isRealDate(to)) throw invalid('from과 to는 함께 YYYY-MM-DD 형식으로 주어야 합니다');
  if (to < from) throw invalid('to는 from보다 빠를 수 없습니다');
  return { from, to };
}

// GET /schedules 쿼리 (FR-07, FR-08, PR-31). 정렬 기준은 허용 목록에서만 고른다
export function parseScheduleListQuery(query) {
  const sort = single(query.sort, 'sort') ?? 'start';
  if (!SORT_KEYS.includes(sort)) throw invalid('sort는 start 또는 end여야 합니다');
  return {
    ownerIds: parseIdList(query.ownerIds, 'ownerIds'),
    categoryIds: parseIdList(query.categoryIds, 'categoryIds'),
    statuses: parseStatuses(query.statuses),
    period: parsePeriod(query, { required: false }),
    sort,
  };
}

// GET /occurrences 쿼리 (FR-09, VR-10). 한 번에 펼치는 범위는 최대 366일 (제안)
export const OCCURRENCE_RANGE_MAX_DAYS = 366;
export function parseOccurrenceQuery(query) {
  const period = parsePeriod(query, { required: true });
  if (daysBetween(period.from, period.to) + 1 > OCCURRENCE_RANGE_MAX_DAYS) {
    throw invalid(`조회 범위는 ${OCCURRENCE_RANGE_MAX_DAYS}일 이하여야 합니다`);
  }
  return {
    ownerIds: parseIdList(query.ownerIds, 'ownerIds'),
    categoryIds: parseIdList(query.categoryIds, 'categoryIds'),
    period,
  };
}

// POST /schedules/:id/move 본문 (FR-12, BR-07)
export function validateMoveInput(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw invalid('요청 본문이 올바르지 않습니다');
  if (!isRealDate(body.toStartDate)) throw invalid('toStartDate는 YYYY-MM-DD 형식이어야 합니다');
  if (!isNil(body.fromOccurrenceStartDate) && !isRealDate(body.fromOccurrenceStartDate)) {
    throw invalid('fromOccurrenceStartDate는 YYYY-MM-DD 형식이어야 합니다');
  }
  if (!isNil(body.toStartTime) && !isTime(body.toStartTime)) throw invalid('toStartTime은 HH:mm 형식이어야 합니다');
  return {
    fromOccurrenceStartDate: body.fromOccurrenceStartDate ?? null,
    toStartDate: body.toStartDate,
    toStartTime: body.toStartTime ?? null,
  };
}
