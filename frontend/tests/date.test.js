import { describe, expect, it } from 'vitest';
import {
  addDays, addMonths, compareDates, dayLabel, dayOfWeek, daysInMonth, diffDays, eachDay, endOfMonth, formatDate,
  formatDateSpan, formatMonthDay, formatTime, formatTimeSpan, isValidDateString, monthGridRange, monthRange,
  parseDate, startOfMonth, todayString, weekRange,
} from '../src/utils/date.js';

describe('parseDate·isValidDateString', () => {
  it('올바른 일자를 쪼갠다', () => {
    expect(parseDate('2026-12-17')).toEqual({ year: 2026, month: 12, day: 17 });
    expect(parseDate('2028-02-29')).toEqual({ year: 2028, month: 2, day: 29 }); // 윤일
  });
  it('형식·존재하지 않는 날짜·문자열이 아닌 값은 null', () => {
    for (const bad of ['2026-02-29', '2026-13-01', '2026-00-10', '2026-12-32', '2026-1-1', '', 'abc', null, undefined, 20261217]) {
      expect(parseDate(bad)).toBeNull();
      expect(isValidDateString(bad)).toBe(false);
    }
    expect(isValidDateString('2026-12-17')).toBe(true);
  });
});

describe('계산', () => {
  it('formatDate는 0을 채운다', () => expect(formatDate(2026, 3, 5)).toBe('2026-03-05'));
  it('daysInMonth', () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2026, 12)).toBe(31);
  });
  it('addDays는 달·해를 넘긴다', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-17', 0)).toBe('2026-12-17');
  });
  it('addMonths는 없는 날짜를 말일로 맞춘다', () => {
    expect(addMonths('2026-12-31', 2)).toBe('2027-02-28');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-17', 1)).toBe('2027-01-17');
    expect(addMonths('2026-01-17', -1)).toBe('2025-12-17');
    expect(addMonths('2026-01-17', -13)).toBe('2024-12-17');
  });
  it('compareDates·diffDays', () => {
    expect(compareDates('2026-12-16', '2026-12-17')).toBe(-1);
    expect(compareDates('2026-12-17', '2026-12-17')).toBe(0);
    expect(compareDates('2027-01-01', '2026-12-17')).toBe(1);
    expect(diffDays('2026-12-17', '2026-12-20')).toBe(3);
    expect(diffDays('2026-12-17', '2026-12-10')).toBe(-7);
  });
  it('유효하지 않은 일자는 계산에서 오류', () => {
    expect(() => addDays('2026-02-30', 1)).toThrow(RangeError);
    expect(() => compareDates('x', '2026-01-01')).toThrow();
  });
  it('요일', () => {
    expect(dayOfWeek('2026-12-17')).toBe(4); // 목요일
    expect(dayLabel('2026-12-17')).toBe('목');
    expect(dayLabel('2026-12-13')).toBe('일');
  });
  it('eachDay', () => {
    expect(eachDay('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(eachDay('2026-12-02', '2026-12-01')).toEqual([]);
  });
});

describe('범위', () => {
  it('월 범위', () => {
    expect(monthRange(2026, 12)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(monthRange(2026, 2)).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(startOfMonth('2026-12-17')).toBe('2026-12-01');
    expect(endOfMonth('2026-12-17')).toBe('2026-12-31');
  });
  it('주 범위: 일요일 시작(기본)과 월요일 시작', () => {
    expect(weekRange('2026-12-17')).toEqual({ from: '2026-12-13', to: '2026-12-19' });
    expect(weekRange('2026-12-13')).toEqual({ from: '2026-12-13', to: '2026-12-19' }); // 일요일 당일
    expect(weekRange('2026-12-17', 1)).toEqual({ from: '2026-12-14', to: '2026-12-20' });
    expect(weekRange('2026-12-13', 1)).toEqual({ from: '2026-12-07', to: '2026-12-13' });
  });
  it('월 격자 범위는 첫 주 시작~마지막 주 끝', () => {
    expect(monthGridRange(2026, 12)).toEqual({ from: '2026-11-29', to: '2027-01-02' });
    expect(monthGridRange(2026, 2)).toEqual({ from: '2026-02-01', to: '2026-02-28' }); // 정확히 4주
    expect(monthGridRange(2026, 12, 1)).toEqual({ from: '2026-11-30', to: '2027-01-03' });
  });
  it('todayString은 주입한 시각의 로컬 날짜', () => {
    expect(todayString(new Date(2026, 11, 7, 23, 59))).toBe('2026-12-07');
    expect(todayString()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('표시 형식', () => {
  it('MM/DD', () => {
    expect(formatMonthDay('2026-12-02')).toBe('12/02');
    expect(formatMonthDay('bad')).toBe('');
  });
  it('HH:mm', () => {
    expect(formatTime('10:00')).toBe('10:00');
    expect(formatTime('09:05:30')).toBe('09:05');
    expect(formatTime(null)).toBe('');
    expect(formatTime('25:00')).toBe('');
  });
  it('기간·시간 범위', () => {
    expect(formatDateSpan('2026-12-02', '2026-12-02')).toBe('12/02');
    expect(formatDateSpan('2026-12-10', '2026-12-12')).toBe('12/10~12/12');
    expect(formatDateSpan('2026-12-10', null)).toBe('12/10');
    expect(formatTimeSpan('10:00', '11:00')).toBe('10:00~11:00');
    expect(formatTimeSpan(null, null)).toBe('종일');
  });
});
