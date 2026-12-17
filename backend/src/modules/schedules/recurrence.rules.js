// 반복 회차 규칙 (BR-08, BR-09, VR-10, Q-04, Q-17, FR-18). DB, Express, 현재 시각을 쓰지 않는 순수 함수
// 일자는 'YYYY-MM-DD' 문자열이다 (PR-20). 회차는 저장하지 않고 계산한다 (BR-09)

export const RECURRENCES = Object.freeze(['none', 'yearly', 'monthly', 'weekly', 'daily']);

// 한 회차의 최대 길이(일, 시작·종료일 포함). 주기와 같은 길이는 허용한다 (FR-18의 2번)
// 매월은 가장 짧은 달(28일), 매년은 365일 기준 (제안)이라 회차가 어느 달·해에도 겹치지 않는다
const MAX_OCCURRENCE_DAYS = Object.freeze({ daily: 1, weekly: 7, monthly: 28, yearly: 365 });
const MS_PER_DAY = 86_400_000;

const parse = (date) => {
  const [y, m, d] = date.split('-').map(Number);
  return { y, m, d };
};
const toUtc = (date) => { const { y, m, d } = parse(date); return Date.UTC(y, m - 1, d); };
const format = (ms) => new Date(ms).toISOString().slice(0, 10);
const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m은 1~12

export const addDays = (date, days) => format(toUtc(date) + days * MS_PER_DAY);
export const daysBetween = (from, to) => Math.round((toUtc(to) - toUtc(from)) / MS_PER_DAY);

// BR-08: 한 회차의 길이가 주기를 넘으면 거부. 반복 없음은 항상 유효
export function isOccurrenceLengthValid({ startDate, endDate, recurrence }) {
  if (recurrence === 'none') return true;
  return daysBetween(startDate, endDate) + 1 <= MAX_OCCURRENCE_DAYS[recurrence];
}

// Q-17: 반복 종료일은 없거나(무기한) 시작일자 이상이어야 한다. 반복 없음에는 종료일이 없어야 한다
export function isRecurrenceEndValid({ startDate, recurrence, recurrenceEndDate }) {
  if (recurrenceEndDate === null || recurrenceEndDate === undefined) return true;
  if (recurrence === 'none') return false;
  return recurrenceEndDate >= startDate;
}

// index번째 회차의 시작일자 (0이 첫 회차). 없는 날짜는 그 달의 말일로 보정한다 (Q-04)
// 항상 첫 회차 기준으로 계산하므로 보정이 다음 회차에 누적되지 않는다
export function occurrenceStart(startDate, recurrence, index) {
  switch (recurrence) {
    case 'daily': return addDays(startDate, index);
    case 'weekly': return addDays(startDate, index * 7);
    case 'monthly': {
      const { y, m, d } = parse(startDate);
      const total = (y * 12 + (m - 1)) + index;
      const year = Math.floor(total / 12);
      const month = (total % 12) + 1;
      return format(Date.UTC(year, month - 1, Math.min(d, daysInMonth(year, month))));
    }
    case 'yearly': {
      const { y, m, d } = parse(startDate);
      const year = y + index;
      return format(Date.UTC(year, m - 1, Math.min(d, daysInMonth(year, m))));
    }
    default: throw new Error(`반복 주기가 아닙니다: ${recurrence}`);
  }
}

// date 이하에서 시작하는 마지막 회차 번호의 추정값(±1 오차). 음수일 수 있다
function estimateIndex(startDate, recurrence, date) {
  switch (recurrence) {
    case 'daily': return daysBetween(startDate, date);
    case 'weekly': return Math.floor(daysBetween(startDate, date) / 7);
    case 'monthly': {
      const a = parse(startDate); const b = parse(date);
      return (b.y - a.y) * 12 + (b.m - a.m);
    }
    default: return parse(date).y - parse(startDate).y; // yearly
  }
}

// date 이하에서 시작하는 마지막 회차 번호. 첫 회차가 date보다 늦으면 -1. 반복 종료일을 넘는 회차는 제외한다
function lastIndexStartingOnOrBefore(schedule, date) {
  const { startDate, recurrence, recurrenceEndDate } = schedule;
  let limit = date;
  if (recurrenceEndDate && recurrenceEndDate < limit) limit = recurrenceEndDate; // Q-17: 종료일 당일 시작은 포함
  if (limit < startDate) return -1;
  let index = Math.max(0, estimateIndex(startDate, recurrence, limit));
  while (occurrenceStart(startDate, recurrence, index + 1) <= limit) index += 1;
  while (index >= 0 && occurrenceStart(startDate, recurrence, index) > limit) index -= 1;
  return index;
}

const lengthDays = (schedule) => daysBetween(schedule.startDate, schedule.endDate);
const occurrenceAt = (schedule, index) => {
  const startDate = occurrenceStart(schedule.startDate, schedule.recurrence, index);
  return { startDate, endDate: addDays(startDate, lengthDays(schedule)) };
};

// 기간 [from, to]와 하루라도 겹치는지 (VR-06)
export const overlapsPeriod = (occurrence, from, to) => occurrence.startDate <= to && occurrence.endDate >= from;

// VR-10: 조회 범위 [from, to]에 속한(겹치는) 모든 회차. 반복 없음은 한 건. 종료일 안에 시작한 여러 날 회차는 끝까지 포함한다 (Q-17)
export function expandOccurrences(schedule, from, to) {
  if (schedule.recurrence === 'none') {
    const only = { startDate: schedule.startDate, endDate: schedule.endDate };
    return overlapsPeriod(only, from, to) ? [only] : [];
  }
  const last = lastIndexStartingOnOrBefore(schedule, to);
  if (last < 0) return [];
  // 회차 길이는 주기 이하이므로 from보다 두 회차 이전부터는 겹칠 수 없다
  const first = Math.max(0, lastIndexStartingOnOrBefore({ ...schedule, recurrenceEndDate: null }, from) - 2);
  const result = [];
  for (let index = first; index <= last; index += 1) {
    const occurrence = occurrenceAt(schedule, index);
    if (overlapsPeriod(occurrence, from, to)) result.push(occurrence);
  }
  return result;
}

// Q-02: date까지 시작한 가장 최근 회차. 아직 시작 전이면 null. 반복 없음은 하나뿐인 회차
export function latestStartedOccurrence(schedule, date) {
  if (schedule.recurrence === 'none') {
    return schedule.startDate <= date ? { startDate: schedule.startDate, endDate: schedule.endDate } : null;
  }
  const index = lastIndexStartingOnOrBefore(schedule, date);
  return index < 0 ? null : occurrenceAt(schedule, index);
}

// 회차 완료 요청의 날짜가 실제 회차 시작일자인지 (FR-19, BE-14)
export function isOccurrenceStartDate(schedule, date) {
  if (schedule.recurrence === 'none') return false;
  const index = lastIndexStartingOnOrBefore(schedule, date);
  return index >= 0 && occurrenceStart(schedule.startDate, schedule.recurrence, index) === date;
}

// 시작이 beforeDate보다 앞선(이미 지난) 모든 회차의 시작일자 (Q-02 기한 경과 판정용)
export function listStartedOccurrenceDates(schedule, date) {
  if (schedule.recurrence === 'none') return schedule.startDate <= date ? [schedule.startDate] : [];
  const last = lastIndexStartingOnOrBefore(schedule, date);
  return Array.from({ length: last + 1 }, (_, i) => occurrenceStart(schedule.startDate, schedule.recurrence, i));
}

// 끝이 date보다 앞선(이미 끝난) 회차 수와 그 마지막 시작일자. 회차를 펼치지 않고 번호로만 센다(보안 점검 #1: 연산량이 회차 수에 비례하지 않게 한다)
export function countEndedOccurrences(schedule, date) {
  if (schedule.recurrence === 'none') return 0;
  const cutoff = addDays(date, -daysBetween(schedule.startDate, schedule.endDate) - 1); // 시작이 cutoff 이하이면 끝이 date보다 앞선다
  return { count: lastIndexStartingOnOrBefore(schedule, cutoff) + 1, cutoff };
}

// VR-06, VR-07, FR-19의 2번: 기간 [from, to]와 겹치는 회차가 하나라도 있는지. 반복 없음은 일정 자체로 판정
export const hasOccurrenceInPeriod = (schedule, from, to) => expandOccurrences(schedule, from, to).length > 0;
