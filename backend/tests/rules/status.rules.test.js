import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dateStatus, plainStatus, listStatus, hasOverdueOccurrence, matchesStatusFilter } from '../../src/modules/schedules/status.rules.js';

const TODAY = '2026-12-16';
const one = (startDate, endDate, extra = {}) => ({ startDate, endDate, recurrence: 'none', recurrenceEndDate: null, isCompleted: false, ...extra });
const weekly = (extra = {}) => one('2026-12-02', '2026-12-02', { recurrence: 'weekly', ...extra });

test('FR-06-1 오늘 12/16 기준: 12/17 시작은 시작 전, 12/15~16은 진행 중, 12/14~15는 기한 경과', () => {
  assert.equal(dateStatus(one('2026-12-17', '2026-12-17'), TODAY), 'not_started');
  assert.equal(dateStatus(one('2026-12-15', '2026-12-16'), TODAY), 'in_progress');
  assert.equal(dateStatus(one('2026-12-14', '2026-12-15'), TODAY), 'overdue');
});

test('Q-01 당일 일정은 종료시간이 지나도 진행 중이다', () => {
  assert.equal(dateStatus(one('2026-12-16', '2026-12-16'), TODAY), 'in_progress');
});

test('ST-01 완료는 날짜와 관계없이 완료, ST-03 해제하면 날짜 기준으로 돌아간다', () => {
  const past = one('2026-12-01', '2026-12-02');
  assert.equal(plainStatus({ ...past, isCompleted: true }, TODAY), 'completed');
  assert.equal(plainStatus({ ...one('2026-12-20', '2026-12-21'), isCompleted: true }, TODAY), 'completed');
  assert.equal(plainStatus({ ...past, isCompleted: false }, TODAY), 'overdue');
  assert.equal(plainStatus(one('2026-12-20', '2026-12-21'), TODAY), 'not_started');
});

test('Q-02 SC-11: 12/2 시작 매주, 12/9 회차 완료 → 목록 상태는 12/16 회차 기준 진행 중', () => {
  const done = new Set(['2026-12-09']);
  assert.equal(listStatus(weekly(), TODAY, done), 'in_progress');
  assert.equal(listStatus(weekly(), '2026-12-15', done), 'completed'); // 12/9 회차가 최근이고 완료
  assert.equal(listStatus(weekly(), '2026-12-17', new Set(['2026-12-16'])), 'completed');
});

test('Q-02 첫 회차 전이면 첫 회차 기준(시작 전). 반복 없음은 plainStatus와 같다', () => {
  assert.equal(listStatus(weekly(), '2026-12-01'), 'not_started');
  assert.equal(listStatus(one('2026-12-14', '2026-12-15'), TODAY), 'overdue');
  assert.equal(listStatus(one('2026-12-14', '2026-12-15', { isCompleted: true }), TODAY), 'completed');
});

test('Q-02 SC-11-6 지난 미완료 회차(12/2)가 있으면 기한 경과 필터에 포함', () => {
  const done = new Set(['2026-12-09']);
  assert.equal(hasOverdueOccurrence(weekly(), TODAY, done), true); // 12/2 미완료
  assert.equal(matchesStatusFilter(weekly(), TODAY, done, ['overdue']), true);
  assert.equal(matchesStatusFilter(weekly(), TODAY, done, ['in_progress']), true);
  assert.equal(matchesStatusFilter(weekly(), TODAY, done, ['completed']), false);
});

test('Q-02 지난 회차를 모두 완료하면 기한 경과에서 빠진다', () => {
  const all = new Set(['2026-12-02', '2026-12-09']);
  assert.equal(hasOverdueOccurrence(weekly(), TODAY, all), false);
  assert.equal(matchesStatusFilter(weekly(), TODAY, all, ['overdue']), false);
  assert.equal(hasOverdueOccurrence(weekly(), '2026-12-01'), false); // 아직 시작 전
});

test('Q-02 여러 날 회차가 진행 중이면 지난 회차로 보지 않는다', () => {
  const s = one('2026-12-14', '2026-12-16', { recurrence: 'weekly' });
  assert.equal(hasOverdueOccurrence(s, TODAY), false);
  assert.equal(hasOverdueOccurrence(s, '2026-12-17'), true);
});

test('VR-05 반복 없음의 기한 경과 판정과 상태 필터 OR·빈 선택', () => {
  const s = one('2026-12-14', '2026-12-15');
  assert.equal(hasOverdueOccurrence(s, TODAY), true);
  assert.equal(hasOverdueOccurrence(one('2026-12-14', '2026-12-15', { isCompleted: true }), TODAY), false);
  assert.equal(matchesStatusFilter(s, TODAY, new Set(), ['not_started', 'overdue']), true);
  assert.equal(matchesStatusFilter(s, TODAY, new Set(), ['not_started']), false);
  assert.equal(matchesStatusFilter(s, TODAY, new Set(), []), true);
  assert.equal(matchesStatusFilter(s, TODAY, new Set(), undefined), true);
});

import { occurrenceStatus, isOccurrenceCompleted } from '../../src/modules/schedules/status.rules.js';

test('Q-02 FR-19-3 캘린더 회차 상태는 회차별 완료 기록과 회차 날짜로 정한다', () => {
  const done = new Set(['2026-12-09']);
  const occ = (d) => ({ startDate: d, endDate: d });
  assert.equal(occurrenceStatus(weekly(), occ('2026-12-02'), TODAY, done), 'overdue');
  assert.equal(occurrenceStatus(weekly(), occ('2026-12-09'), TODAY, done), 'completed');
  assert.equal(occurrenceStatus(weekly(), occ('2026-12-16'), TODAY, done), 'in_progress');
  assert.equal(occurrenceStatus(weekly(), occ('2026-12-23'), TODAY), 'not_started');
  assert.equal(isOccurrenceCompleted(weekly(), occ('2026-12-09'), done), true);
  assert.equal(isOccurrenceCompleted(weekly(), occ('2026-12-16'), done), false);
  assert.equal(isOccurrenceCompleted(weekly(), occ('2026-12-16')), false);
});

test('ST-01 반복 없음의 회차 상태와 완료 여부는 일정의 값과 같다', () => {
  const plain = one('2026-12-14', '2026-12-15');
  const o = { startDate: plain.startDate, endDate: plain.endDate };
  assert.equal(occurrenceStatus(plain, o, TODAY), 'overdue');
  assert.equal(occurrenceStatus({ ...plain, isCompleted: true }, o, TODAY), 'completed');
  assert.equal(isOccurrenceCompleted(plain, o), false);
  assert.equal(isOccurrenceCompleted({ ...plain, isCompleted: true }, o), true);
});

// 보안 점검 #1: 회차를 펼치지 않는 판정이 펼쳐서 세던 이전 방식과 같은 결과인지, 아주 오래된 시작일에도 빠른지 확인한다
import { listStartedOccurrenceDates, addDays as addDaysRule, daysBetween as daysBetweenRule } from '../../src/modules/schedules/recurrence.rules.js';
test('보안 점검 #1 hasOverdueOccurrence는 회차를 펼치지 않아도 같은 결과다', () => {
  const today = '2026-12-16';
  const cases = [
    { recurrence: 'weekly', startDate: '2026-12-02', endDate: '2026-12-03' },
    { recurrence: 'daily', startDate: '2026-12-10', endDate: '2026-12-10' },
    { recurrence: 'monthly', startDate: '2026-01-31', endDate: '2026-01-31' },
    { recurrence: 'yearly', startDate: '2024-02-29', endDate: '2024-02-29' },
    { recurrence: 'weekly', startDate: '2026-12-02', endDate: '2026-12-02', recurrenceEndDate: '2026-12-09' },
    { recurrence: 'daily', startDate: '2026-12-20', endDate: '2026-12-20' },
  ];
  for (const s of cases) {
    const dates = listStartedOccurrenceDates(s, today);
    const length = daysBetweenRule(s.startDate, s.endDate);
    const all = new Set(dates.filter((d) => addDaysRule(d, length) < today));
    for (const done of [new Set(), new Set(all), new Set([...all].slice(1))]) {
      const expected = [...all].some((d) => !done.has(d));
      assert.equal(hasOverdueOccurrence(s, today, done), expected, JSON.stringify(s));
    }
  }
});

test('보안 점검 #1 1900년부터 매일 반복해도 즉시 판정한다', () => {
  const t0 = Date.now();
  assert.equal(hasOverdueOccurrence({ recurrence: 'daily', startDate: '1900-01-01', endDate: '1900-01-01' }, '2026-12-16', new Set()), true);
  assert.ok(Date.now() - t0 < 200);
});
