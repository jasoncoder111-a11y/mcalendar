// 일정 규칙 (BR-04~BR-08, FR-04의 3~4번, FR-18). DB 없이 판정한다
import { addDays, daysBetween, isOccurrenceLengthValid, isOccurrenceStartDate, isRecurrenceEndValid } from './recurrence.rules.js';

const MINUTES_PER_DAY = 1440;
const toMinutes = (time) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
const toTime = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

// 일자·시간·반복 검증. 위반이 없으면 null, 있으면 오류 코드 (PR-21)
export function findScheduleViolation(s) {
  const hasStart = s.startTime !== null && s.startTime !== undefined;
  const hasEnd = s.endTime !== null && s.endTime !== undefined;
  if (hasStart !== hasEnd) return 'SCHEDULE_TIME_PAIR_REQUIRED'; // BR-05
  if (s.endDate < s.startDate) return 'SCHEDULE_END_BEFORE_START'; // BR-06
  if (hasStart && s.endDate === s.startDate && s.endTime < s.startTime) return 'SCHEDULE_END_BEFORE_START'; // 같으면 허용
  if (!isRecurrenceEndValid(s)) return 'SCHEDULE_RECURRENCE_END_INVALID';
  if (!isOccurrenceLengthValid(s)) return 'SCHEDULE_OCCURRENCE_TOO_LONG'; // BR-08
  return null;
}

// BR-04: 수정, 삭제, 완료, 드래그는 소유자만
export const canModifySchedule = (schedule, userId) => schedule.ownerId === userId;

// BR-07: 길이를 유지하는 이동. 월뷰는 target.startDate만, 주·일뷰는 시간이 있는 일정에 한해 target.startTime도 준다
// 반환의 dayDelta는 반복 일정의 회차 완료 기록을 옮길 일수다 (Q-16)
export function computeMove(schedule, target) {
  const lengthDays = daysBetween(schedule.startDate, schedule.endDate);
  const moved = { startDate: target.startDate, startTime: schedule.startTime ?? null, endTime: schedule.endTime ?? null };
  const timed = moved.startTime !== null;
  if (timed && target.startTime !== undefined && target.startTime !== null) {
    const duration = lengthDays * MINUTES_PER_DAY + toMinutes(schedule.endTime) - toMinutes(schedule.startTime);
    const endAbsolute = toMinutes(target.startTime) + duration;
    moved.startTime = target.startTime;
    moved.endTime = toTime(endAbsolute % MINUTES_PER_DAY);
    moved.endDate = addDays(target.startDate, Math.floor(endAbsolute / MINUTES_PER_DAY));
  } else {
    moved.endDate = addDays(target.startDate, lengthDays);
  }
  return { ...moved, dayDelta: daysBetween(schedule.startDate, target.startDate) };
}

// BR-07, Q-03, FR-12의 5번: 끌어 온 회차(from)를 놓은 지점(target)으로 옮길 때 일정 전체의 새 값
// 반복 일정은 모든 회차가 같은 일수만큼 이동하므로 첫 회차와 반복 종료일도 같은 일수만큼 옮긴다 (제안)
export function computeSeriesMove(schedule, fromDate, target) {
  const shift = daysBetween(fromDate, target.startDate);
  const moved = computeMove(schedule, { startDate: addDays(schedule.startDate, shift), startTime: target.startTime });
  const recurrenceEndDate = schedule.recurrenceEndDate ? addDays(schedule.recurrenceEndDate, moved.dayDelta) : null;
  return { ...moved, recurrenceEndDate };
}

// Q-16: 드래그한 일수만큼 회차 완료 기록을 옮긴다. 옮긴 날짜가 새 일정의 회차가 아니면(말일 보정 차이) 버린다
export function shiftCompletionDates(movedSchedule, dates, dayDelta) {
  return [...dates].map((d) => addDays(d, dayDelta)).filter((d) => isOccurrenceStartDate(movedSchedule, d)).sort();
}

// VR-08, Q-09: 목록 정렬. start는 시작일시, end는 종료일시 오름차순. 같으면 id 순
// 종일 일정은 시작 정렬에서 그날 00:00, 종료 정렬에서 그날 24:00으로 본다 (제안)
export const SORT_KEYS = Object.freeze(['start', 'end']);
const sortValue = (s, key) => (key === 'end' ? `${s.endDate} ${s.endTime ?? '24:00'}` : `${s.startDate} ${s.startTime ?? '00:00'}`);
export function compareSchedules(key) {
  return (a, b) => {
    const x = sortValue(a, key);
    const y = sortValue(b, key);
    if (x !== y) return x < y ? -1 : 1;
    return a.id - b.id;
  };
}

// 캘린더 회차 정렬: 시작일자, 시작시간(종일 먼저), 일정 id 순 (제안)
export function compareOccurrences(a, b) {
  const x = `${a.occurrenceStartDate} ${a.startTime ?? ''}`;
  const y = `${b.occurrenceStartDate} ${b.startTime ?? ''}`;
  if (x !== y) return x < y ? -1 : 1;
  return a.scheduleId - b.scheduleId;
}

// ---- 조회 범위 선택 (PR-11, VR-01~VR-03). 일정 조회에서만 쓰며 공유 모듈 파일을 import하지 않는다(PR-14) ----
// 클라이언트가 고른 id와 조회 가능 범위의 교집합. 범위 밖 id는 오류 없이 빠진다
// requestedIds가 undefined이면 선택 조건이 없는 것이므로 범위 전체를 돌려준다
export function narrowToVisible(visibleIds, requestedIds) {
  if (requestedIds === undefined) return [...visibleIds];
  const visible = new Set(visibleIds);
  return [...new Set(requestedIds)].filter((id) => visible.has(id));
}

// VR-01~VR-03, FR-07의 1~4번: 사용자 선택과 카테고리 선택을 각각 범위와 교집합한 뒤 둘 다 만족하는 카테고리 id
// visibleCategories: [{ id, ownerId }] (조회 가능 범위). 선택이 undefined이면 조건 없음, 빈 배열이면 결과 없음
export function selectVisibleCategoryIds(visibleCategories, { ownerIds, categoryIds } = {}) {
  const owners = new Set(narrowToVisible([...new Set(visibleCategories.map((c) => c.ownerId))], ownerIds));
  const categories = new Set(narrowToVisible(visibleCategories.map((c) => c.id), categoryIds));
  return visibleCategories.filter((c) => owners.has(c.ownerId) && categories.has(c.id)).map((c) => c.id);
}
