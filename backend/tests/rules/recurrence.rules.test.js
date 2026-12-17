import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, daysBetween, isOccurrenceLengthValid, isRecurrenceEndValid, occurrenceStart, expandOccurrences,
  latestStartedOccurrence, isOccurrenceStartDate, listStartedOccurrenceDates, overlapsPeriod,
} from '../../src/modules/schedules/recurrence.rules.js';

const sch = (startDate, endDate, recurrence, recurrenceEndDate = null) => ({ startDate, endDate, recurrence, recurrenceEndDate });
const starts = (occs) => occs.map((o) => o.startDate);

test('날짜 계산 보조 함수', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(daysBetween('2026-12-16', '2026-12-18'), 2);
  assert.equal(daysBetween('2026-12-18', '2026-12-16'), -2);
});

test('Q-04 매월 31일 반복은 30일까지인 달에 30일에 나타난다', () => {
  assert.equal(occurrenceStart('2026-01-31', 'monthly', 1), '2026-02-28');
  assert.equal(occurrenceStart('2026-01-31', 'monthly', 2), '2026-03-31'); // 보정이 누적되지 않는다
  assert.equal(occurrenceStart('2026-01-31', 'monthly', 3), '2026-04-30');
  assert.equal(occurrenceStart('2027-12-31', 'monthly', 2), '2028-02-29'); // 윤년
  assert.equal(occurrenceStart('2026-11-30', 'monthly', 3), '2027-02-28'); // 해를 넘김
});

test('Q-04 매년 2월 29일 반복은 평년에 2월 28일', () => {
  assert.equal(occurrenceStart('2028-02-29', 'yearly', 1), '2029-02-28');
  assert.equal(occurrenceStart('2028-02-29', 'yearly', 4), '2032-02-29');
  assert.equal(occurrenceStart('2026-12-16', 'yearly', 2), '2028-12-16');
});

test('매일·매주 회차 시작일자와 지원하지 않는 주기', () => {
  assert.equal(occurrenceStart('2026-12-30', 'daily', 3), '2027-01-02');
  assert.equal(occurrenceStart('2026-12-02', 'weekly', 2), '2026-12-16');
  assert.throws(() => occurrenceStart('2026-12-02', 'none', 1));
});

test('BR-08 8일짜리 매주 반복은 거부, 주기와 같은 길이는 허용', () => {
  assert.equal(isOccurrenceLengthValid(sch('2026-12-01', '2026-12-08', 'weekly')), false);
  assert.equal(isOccurrenceLengthValid(sch('2026-12-01', '2026-12-07', 'weekly')), true);
  assert.equal(isOccurrenceLengthValid(sch('2026-12-01', '2026-12-02', 'daily')), false);
  assert.equal(isOccurrenceLengthValid(sch('2026-12-01', '2026-12-01', 'daily')), true);
  assert.equal(isOccurrenceLengthValid(sch('2026-12-01', '2026-12-28', 'monthly')), true);
  assert.equal(isOccurrenceLengthValid(sch('2026-12-01', '2026-12-29', 'monthly')), false);
  assert.equal(isOccurrenceLengthValid(sch('2026-01-01', '2026-12-31', 'yearly')), true); // 365일
  assert.equal(isOccurrenceLengthValid(sch('2026-01-01', '2027-01-01', 'yearly')), false); // 366일
  assert.equal(isOccurrenceLengthValid(sch('2026-01-01', '2030-01-01', 'none')), true);
});

test('Q-17 반복 종료일은 시작일자 이상이어야 하고 반복 없음에는 둘 수 없다', () => {
  assert.equal(isRecurrenceEndValid({ startDate: '2026-12-02', recurrence: 'weekly', recurrenceEndDate: null }), true);
  assert.equal(isRecurrenceEndValid({ startDate: '2026-12-02', recurrence: 'weekly' }), true);
  assert.equal(isRecurrenceEndValid({ startDate: '2026-12-02', recurrence: 'weekly', recurrenceEndDate: '2026-12-02' }), true);
  assert.equal(isRecurrenceEndValid({ startDate: '2026-12-02', recurrence: 'weekly', recurrenceEndDate: '2026-12-01' }), false);
  assert.equal(isRecurrenceEndValid({ startDate: '2026-12-02', recurrence: 'none', recurrenceEndDate: '2026-12-30' }), false);
  assert.equal(isRecurrenceEndValid({ startDate: '2026-12-02', recurrence: 'none', recurrenceEndDate: null }), true);
});

test('SC-11 12/2 시작 하루짜리 매주 반복: 12월 회차는 12/2, 9, 16, 23, 30', () => {
  const s = sch('2026-12-02', '2026-12-02', 'weekly');
  assert.deepEqual(starts(expandOccurrences(s, '2026-12-01', '2026-12-31')), ['2026-12-02', '2026-12-09', '2026-12-16', '2026-12-23', '2026-12-30']);
  assert.deepEqual(expandOccurrences(s, '2026-12-10', '2026-12-12'), []); // 목록 기간 12/10~12 → 겹치는 회차 없음
  assert.deepEqual(starts(expandOccurrences(s, '2026-12-08', '2026-12-10')), ['2026-12-09']);
});

test('VR-10 반복 없음은 겹칠 때만 한 건', () => {
  const s = sch('2026-12-16', '2026-12-17', 'none');
  assert.deepEqual(starts(expandOccurrences(s, '2026-12-17', '2026-12-20')), ['2026-12-16']);
  assert.deepEqual(expandOccurrences(s, '2026-12-18', '2026-12-20'), []);
  assert.deepEqual(expandOccurrences(s, '2026-12-01', '2026-12-15'), []);
});

test('VR-10 범위가 첫 회차보다 앞이면 없고, 먼 미래 범위도 정확하다', () => {
  const s = sch('2026-12-02', '2026-12-02', 'weekly');
  assert.deepEqual(expandOccurrences(s, '2026-11-01', '2026-12-01'), []);
  assert.deepEqual(starts(expandOccurrences(s, '2030-01-01', '2030-01-10')), ['2030-01-02', '2030-01-09']);
  const daily = sch('2026-12-01', '2026-12-01', 'daily');
  assert.equal(expandOccurrences(daily, '2026-12-10', '2026-12-12').length, 3);
});

test('VR-10 이전 회차에서 시작해 범위로 이어지는 여러 날 회차를 포함한다', () => {
  const s = sch('2026-12-01', '2026-12-03', 'weekly'); // 12/1~3, 12/8~10
  assert.deepEqual(expandOccurrences(s, '2026-12-09', '2026-12-09'), [{ startDate: '2026-12-08', endDate: '2026-12-10' }]);
  assert.deepEqual(expandOccurrences(s, '2026-12-04', '2026-12-07'), []);
});

test('Q-04 반복 종료일 뒤에는 회차가 없다. 종료일 당일 시작 회차는 포함한다 (Q-17)', () => {
  const s = sch('2026-12-02', '2026-12-02', 'weekly', '2026-12-16');
  assert.deepEqual(starts(expandOccurrences(s, '2026-12-01', '2027-01-31')), ['2026-12-02', '2026-12-09', '2026-12-16']);
  const s2 = sch('2026-12-02', '2026-12-02', 'weekly', '2026-12-15');
  assert.deepEqual(starts(expandOccurrences(s2, '2026-12-01', '2027-01-31')), ['2026-12-02', '2026-12-09']);
});

test('Q-17 종료일 안에 시작한 여러 날 회차는 끝까지 표시한다', () => {
  const s = sch('2026-12-01', '2026-12-03', 'weekly', '2026-12-09'); // 12/8~10 회차는 종료일 뒤까지 이어진다
  const occs = expandOccurrences(s, '2026-12-01', '2026-12-31');
  assert.deepEqual(occs, [{ startDate: '2026-12-01', endDate: '2026-12-03' }, { startDate: '2026-12-08', endDate: '2026-12-10' }]);
  assert.deepEqual(expandOccurrences(s, '2026-12-15', '2026-12-20'), []);
});

test('Q-04 매월 31일 반복 전개와 종료일이 시작일자와 같은 경우', () => {
  const s = sch('2026-01-31', '2026-01-31', 'monthly');
  assert.deepEqual(starts(expandOccurrences(s, '2026-02-01', '2026-04-30')), ['2026-02-28', '2026-03-31', '2026-04-30']);
  const once = sch('2026-12-02', '2026-12-02', 'weekly', '2026-12-02');
  assert.deepEqual(starts(expandOccurrences(once, '2026-12-01', '2026-12-31')), ['2026-12-02']);
});

test('Q-04 매년 반복 전개', () => {
  const s = sch('2028-02-29', '2028-02-29', 'yearly');
  assert.deepEqual(starts(expandOccurrences(s, '2028-01-01', '2030-12-31')), ['2028-02-29', '2029-02-28', '2030-02-28']);
});

test('Q-02 가장 최근에 시작된 회차: 오늘 12/16이면 12/16 회차', () => {
  const s = sch('2026-12-02', '2026-12-02', 'weekly');
  assert.deepEqual(latestStartedOccurrence(s, '2026-12-16'), { startDate: '2026-12-16', endDate: '2026-12-16' });
  assert.deepEqual(latestStartedOccurrence(s, '2026-12-15'), { startDate: '2026-12-09', endDate: '2026-12-09' });
  assert.equal(latestStartedOccurrence(s, '2026-12-01'), null);
  const ended = sch('2026-12-02', '2026-12-02', 'weekly', '2026-12-10');
  assert.equal(latestStartedOccurrence(ended, '2027-06-01').startDate, '2026-12-09');
  const multi = sch('2026-12-01', '2026-12-03', 'weekly');
  assert.deepEqual(latestStartedOccurrence(multi, '2026-12-09'), { startDate: '2026-12-08', endDate: '2026-12-10' });
});

test('Q-02 반복 없음의 최근 회차는 시작했을 때만 있다', () => {
  const s = sch('2026-12-16', '2026-12-17', 'none');
  assert.deepEqual(latestStartedOccurrence(s, '2026-12-16'), { startDate: '2026-12-16', endDate: '2026-12-17' });
  assert.equal(latestStartedOccurrence(s, '2026-12-15'), null);
});

test('FR-19 회차 시작일자 판정', () => {
  const s = sch('2026-12-02', '2026-12-02', 'weekly', '2026-12-30');
  assert.equal(isOccurrenceStartDate(s, '2026-12-09'), true);
  assert.equal(isOccurrenceStartDate(s, '2026-12-10'), false);
  assert.equal(isOccurrenceStartDate(s, '2026-12-01'), false);
  assert.equal(isOccurrenceStartDate(s, '2027-01-06'), false); // 종료일 뒤
  assert.equal(isOccurrenceStartDate(sch('2026-12-02', '2026-12-02', 'none'), '2026-12-02'), false);
});

test('Q-02 지난 회차 시작일자 목록', () => {
  const s = sch('2026-12-02', '2026-12-02', 'weekly');
  assert.deepEqual(listStartedOccurrenceDates(s, '2026-12-16'), ['2026-12-02', '2026-12-09', '2026-12-16']);
  assert.deepEqual(listStartedOccurrenceDates(s, '2026-12-01'), []);
  assert.deepEqual(listStartedOccurrenceDates(sch('2026-12-02', '2026-12-02', 'none'), '2026-12-16'), ['2026-12-02']);
  assert.deepEqual(listStartedOccurrenceDates(sch('2026-12-20', '2026-12-20', 'none'), '2026-12-16'), []);
});

test('VR-06 기간 겹침은 하루라도 겹치면 참', () => {
  const occ = { startDate: '2026-12-10', endDate: '2026-12-12' };
  assert.equal(overlapsPeriod(occ, '2026-12-12', '2026-12-20'), true);
  assert.equal(overlapsPeriod(occ, '2026-12-13', '2026-12-20'), false);
  assert.equal(overlapsPeriod(occ, '2026-12-01', '2026-12-09'), false);
});

import { hasOccurrenceInPeriod } from '../../src/modules/schedules/recurrence.rules.js';

test('VR-07 FR-19-2 기간과 겹치는 회차가 있을 때만 포함한다(12/2 시작 매주)', () => {
  const w = sch('2026-12-02', '2026-12-02', 'weekly');
  assert.equal(hasOccurrenceInPeriod(w, '2026-12-10', '2026-12-12'), false);
  assert.equal(hasOccurrenceInPeriod(w, '2026-12-08', '2026-12-10'), true);
  assert.equal(hasOccurrenceInPeriod(sch('2026-12-12', '2026-12-15', 'none'), '2026-12-10', '2026-12-12'), true); // FR-07-6
  assert.equal(hasOccurrenceInPeriod(sch('2026-12-13', '2026-12-13', 'none'), '2026-12-10', '2026-12-12'), false);
  assert.equal(hasOccurrenceInPeriod(sch('2026-11-01', '2026-11-01', 'daily', '2026-11-30'), '2026-12-01', '2026-12-31'), false); // Q-04
});
