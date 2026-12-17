import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findScheduleViolation, canModifySchedule, computeMove } from '../../src/modules/schedules/schedule.rules.js';

const base = { startDate: '2026-12-16', endDate: '2026-12-16', startTime: null, endTime: null, recurrence: 'none', recurrenceEndDate: null };
const v = (o) => findScheduleViolation({ ...base, ...o });

test('BR-06 시작과 종료가 같으면 허용(종일, 같은 시각)', () => {
  assert.equal(v({}), null);
  assert.equal(v({ startTime: '10:00', endTime: '10:00' }), null);
  assert.equal(v({ endDate: '2026-12-17', startTime: '10:00', endTime: '09:00' }), null); // 날짜가 늦으면 시간은 무관
});

test('FR-04-3 시간이 하나만 있으면 거부', () => {
  assert.equal(v({ startTime: '10:00' }), 'SCHEDULE_TIME_PAIR_REQUIRED');
  assert.equal(v({ endTime: '10:00' }), 'SCHEDULE_TIME_PAIR_REQUIRED');
  assert.equal(v({ startTime: '10:00', endTime: undefined }), 'SCHEDULE_TIME_PAIR_REQUIRED');
});

test('FR-04-4 종료일자가 빠르거나 같은 날 종료시간이 빠르면 거부', () => {
  assert.equal(v({ endDate: '2026-12-15' }), 'SCHEDULE_END_BEFORE_START');
  assert.equal(v({ startTime: '10:00', endTime: '09:59' }), 'SCHEDULE_END_BEFORE_START');
});

test('BR-08 반복 길이 초과와 Q-17 반복 종료일 위반', () => {
  assert.equal(v({ recurrence: 'weekly', endDate: '2026-12-23' }), 'SCHEDULE_OCCURRENCE_TOO_LONG');
  assert.equal(v({ recurrence: 'weekly', endDate: '2026-12-22' }), null);
  assert.equal(v({ recurrence: 'weekly', recurrenceEndDate: '2026-12-15' }), 'SCHEDULE_RECURRENCE_END_INVALID');
  assert.equal(v({ recurrence: 'none', recurrenceEndDate: '2026-12-30' }), 'SCHEDULE_RECURRENCE_END_INVALID');
  assert.equal(v({ recurrence: 'weekly', recurrenceEndDate: '2026-12-30' }), null);
});

test('BR-04 소유자만 수정할 수 있다', () => {
  assert.equal(canModifySchedule({ ownerId: 1 }, 1), true);
  assert.equal(canModifySchedule({ ownerId: 1 }, 2), false);
});

test('BR-07 16~17일 일정을 20일로 옮기면 20~21일이다(월뷰)', () => {
  const m = computeMove({ ...base, endDate: '2026-12-17' }, { startDate: '2026-12-20' });
  assert.deepEqual([m.startDate, m.endDate, m.dayDelta], ['2026-12-20', '2026-12-21', 4]);
});

test('BR-07 월뷰는 시간을 바꾸지 않고 주·일뷰는 시간도 옮긴다', () => {
  const timed = { ...base, startTime: '09:00', endTime: '10:30' };
  const month = computeMove(timed, { startDate: '2026-12-18' });
  assert.deepEqual([month.startTime, month.endTime, month.endDate], ['09:00', '10:30', '2026-12-18']);
  const week = computeMove(timed, { startDate: '2026-12-18', startTime: '14:00' });
  assert.deepEqual([week.startTime, week.endTime, week.endDate], ['14:00', '15:30', '2026-12-18']);
});

test('BR-07 시간 이동으로 종료가 자정을 넘으면 종료일자가 하루 늘고 여러 날 일정의 길이가 유지된다', () => {
  const timed = { ...base, startTime: '09:00', endTime: '10:30' };
  const over = computeMove(timed, { startDate: '2026-12-18', startTime: '23:00' });
  assert.deepEqual([over.endDate, over.endTime], ['2026-12-19', '00:30']);
  const multi = { ...base, endDate: '2026-12-17', startTime: '22:00', endTime: '08:00' }; // 10시간
  const sameDay = computeMove(multi, { startDate: '2026-12-20', startTime: '12:00' });
  assert.deepEqual([sameDay.endDate, sameDay.endTime], ['2026-12-20', '22:00']); // 길이(10시간)가 유지된다
  const crossing = computeMove(multi, { startDate: '2026-12-20', startTime: '23:00' });
  assert.deepEqual([crossing.endDate, crossing.endTime], ['2026-12-21', '09:00']);
});

test('BR-07 종일 일정은 시간을 줘도 날짜만 옮기고 dayDelta는 음수도 된다', () => {
  const m = computeMove(base, { startDate: '2026-12-10', startTime: '10:00' });
  assert.deepEqual([m.startTime, m.endTime, m.endDate, m.dayDelta], [null, null, '2026-12-10', -6]);
  const n = computeMove({ ...base, startTime: '09:00', endTime: '10:00' }, { startDate: '2026-12-17', startTime: null });
  assert.deepEqual([n.startTime, n.endTime], ['09:00', '10:00']);
});

import { computeSeriesMove, shiftCompletionDates, compareSchedules, compareOccurrences } from '../../src/modules/schedules/schedule.rules.js';

test('BR-07 Q-03 반복 일정은 끌어 온 회차와 놓은 지점의 차이만큼 첫 회차와 반복 종료일을 옮긴다', () => {
  const w = { ...base, startDate: '2026-12-02', endDate: '2026-12-02', startTime: '10:00', endTime: '11:00', recurrence: 'weekly', recurrenceEndDate: '2026-12-30' };
  assert.deepEqual(computeSeriesMove(w, '2026-12-16', { startDate: '2026-12-18' }),
    { startDate: '2026-12-04', endDate: '2026-12-04', startTime: '10:00', endTime: '11:00', dayDelta: 2, recurrenceEndDate: '2027-01-01' });
  assert.deepEqual(computeSeriesMove(w, '2026-12-09', { startDate: '2026-12-09', startTime: '14:00' }),
    { startDate: '2026-12-02', endDate: '2026-12-02', startTime: '14:00', endTime: '15:00', dayDelta: 0, recurrenceEndDate: '2026-12-30' });
  assert.equal(computeSeriesMove(w, '2026-12-16', { startDate: '2026-12-18', startTime: null }).startTime, '10:00'); // 시간 생략(월뷰)
  const plain = { ...base, startDate: '2026-12-16', endDate: '2026-12-17' }; // 반복 종료일 없음
  assert.deepEqual(computeSeriesMove(plain, '2026-12-16', { startDate: '2026-12-20' }),
    { startDate: '2026-12-20', endDate: '2026-12-21', startTime: null, endTime: null, dayDelta: 4, recurrenceEndDate: null });
});

test('Q-16 드래그한 일수만큼 회차 완료 기록을 옮기고 새 회차가 아닌 날짜는 버린다', () => {
  const moved = { ...base, startDate: '2026-12-04', endDate: '2026-12-04', recurrence: 'weekly' };
  assert.deepEqual(shiftCompletionDates(moved, new Set(['2026-12-16', '2026-12-09']), 2), ['2026-12-11', '2026-12-18']);
  // 1/31 매월 → 1/30으로 -1일: 2/28 기록은 2/27이 되지만 새 회차(2/28)가 아니므로 버린다
  const monthly = { ...base, startDate: '2027-01-30', endDate: '2027-01-30', recurrence: 'monthly' };
  assert.deepEqual(shiftCompletionDates(monthly, ['2027-01-31', '2027-02-28'], -1), ['2027-01-30']);
  assert.deepEqual(shiftCompletionDates(moved, [], 3), []);
});

test('VR-08 Q-09 시작일시·종료일시 정렬, 종일은 시작 정렬에서 00:00·종료 정렬에서 24:00, 같으면 id 순', () => {
  const s = (id, startDate, endDate, startTime = null, endTime = null) => ({ id, startDate, endDate, startTime, endTime });
  const items = [s(1, '2026-12-16', '2026-12-16', '14:00', '15:00'), s(2, '2026-12-16', '2026-12-16'), s(3, '2026-12-16', '2026-12-16', '09:00', '10:00'), s(4, '2026-12-15', '2026-12-17'), s(5, '2026-12-16', '2026-12-16')];
  assert.deepEqual([...items].sort(compareSchedules('start')).map((x) => x.id), [4, 2, 5, 3, 1]);
  assert.deepEqual([...items].sort(compareSchedules('end')).map((x) => x.id), [3, 1, 2, 5, 4]);
  const byStart = compareSchedules('start');
  assert.ok(byStart(items[3], items[0]) < 0 && byStart(items[0], items[3]) > 0 && byStart(items[1], items[4]) < 0);
});

test('VR-10 캘린더 회차는 시작일자, 종일 먼저, 시작시간, 일정 id 순', () => {
  const o = (scheduleId, occurrenceStartDate, startTime = null) => ({ scheduleId, occurrenceStartDate, startTime });
  const items = [o(3, '2026-12-16', '10:00'), o(2, '2026-12-16'), o(1, '2026-12-16'), o(4, '2026-12-15', '23:00')];
  assert.deepEqual([...items].sort(compareOccurrences).map((x) => x.scheduleId), [4, 1, 2, 3]);
  assert.ok(compareOccurrences(items[3], items[0]) < 0 && compareOccurrences(items[0], items[3]) > 0);
});
