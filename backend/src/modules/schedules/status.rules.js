// 일정 상태 규칙 (ST-01~ST-04, Q-01, Q-02, PR-26). 오늘 날짜는 인자로 받는다
import { addDays, countEndedOccurrences, daysBetween, isOccurrenceStartDate, latestStartedOccurrence } from './recurrence.rules.js';

export const STATUSES = Object.freeze(['not_started', 'in_progress', 'completed', 'overdue']);

// ST-02, Q-01: 시간이 아닌 일자 기준. 당일은 종료시간이 지나도 진행 중
export function dateStatus({ startDate, endDate }, today) {
  if (startDate > today) return 'not_started';
  if (endDate < today) return 'overdue';
  return 'in_progress';
}

// 반복 일정이 아닌 일정: 완료는 소유자가 지정하고 해제하면 날짜 기준으로 돌아간다 (ST-01, ST-03)
export function plainStatus(schedule, today) {
  return schedule.isCompleted ? 'completed' : dateStatus(schedule, today);
}

// completedDates: 완료한 회차의 시작일자 집합 (occurrence_completions)
// 목록 상태: 가장 최근에 시작된 회차(없으면 첫 회차)의 상태 (Q-02)
export function listStatus(schedule, today, completedDates = new Set()) {
  if (schedule.recurrence === 'none') return plainStatus(schedule, today);
  const occurrence = latestStartedOccurrence(schedule, today)
    ?? { startDate: schedule.startDate, endDate: addDays(schedule.startDate, daysBetween(schedule.startDate, schedule.endDate)) };
  return completedDates.has(occurrence.startDate) ? 'completed' : dateStatus(occurrence, today);
}

// 지난 미완료 회차가 하나라도 있으면 true (Q-02: 기한 경과 필터에도 나타난다)
export function hasOverdueOccurrence(schedule, today, completedDates = new Set()) {
  if (schedule.recurrence === 'none') return plainStatus(schedule, today) === 'overdue';
  // 끝난 회차 수 > 그중 완료한 회차 수 이면 미완료 지난 회차가 있다. 회차를 펼치지 않는다
  const { count, cutoff } = countEndedOccurrences(schedule, today);
  if (count === 0) return false;
  const completedEnded = [...completedDates].filter((d) => d <= cutoff && isOccurrenceStartDate(schedule, d)).length;
  return count > completedEnded;
}

// VR-05: 여러 상태는 OR. 반복 일정은 기한 경과 필터에 지난 미완료 회차도 포함한다. 선택이 비어 있으면 조건 없음
export function matchesStatusFilter(schedule, today, completedDates, statuses) {
  if (!statuses || statuses.length === 0) return true;
  if (statuses.includes(listStatus(schedule, today, completedDates))) return true;
  return statuses.includes('overdue') && hasOverdueOccurrence(schedule, today, completedDates);
}

// 캘린더 회차 하나의 상태 (Q-02, FR-19의 3번). 반복 없음은 일정의 상태와 같다
export function occurrenceStatus(schedule, occurrence, today, completedDates = new Set()) {
  if (schedule.recurrence === 'none') return plainStatus(schedule, today);
  return completedDates.has(occurrence.startDate) ? 'completed' : dateStatus(occurrence, today);
}

// 회차 완료 여부 (Q-02). 반복 없음은 일정의 완료 여부
export function isOccurrenceCompleted(schedule, occurrence, completedDates = new Set()) {
  if (schedule.recurrence === 'none') return schedule.isCompleted === true;
  return completedDates.has(occurrence.startDate);
}
