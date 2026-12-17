import { describe, expect, it } from 'vitest';
import { describeScheduleError, emptyForm, formFromSchedule, toScheduleInput } from '../src/features/schedules/form/scheduleForm.js';

describe('emptyForm', () => {
  it('?date가 올바르면 시작·종료 일자 초기값', () => {
    const f = emptyForm({ date: '2026-12-18', today: '2026-12-01', categoryId: 10 });
    expect(f).toMatchObject({ startDate: '2026-12-18', endDate: '2026-12-18', categoryId: '10', recurrence: 'none', title: '' });
  });
  it('없거나 틀리면 오늘', () => {
    expect(emptyForm({ today: '2026-12-01' }).startDate).toBe('2026-12-01');
    expect(emptyForm({ date: '2026-02-30', today: '2026-12-01' }).startDate).toBe('2026-12-01');
    expect(emptyForm({ date: null, today: '2026-12-01' }).categoryId).toBe('');
  });
});

describe('formFromSchedule·toScheduleInput', () => {
  const schedule = {
    title: '회의', startDate: '2026-12-16', endDate: '2026-12-16', startTime: null, endTime: null,
    category: { id: 11, name: '업무' }, recurrence: 'weekly', recurrenceEndDate: '2026-12-31',
  };
  it('서버 값(null)은 빈 문자열로', () => {
    expect(formFromSchedule(schedule)).toEqual({
      title: '회의', startDate: '2026-12-16', endDate: '2026-12-16', startTime: '', endTime: '',
      categoryId: '11', recurrence: 'weekly', recurrenceEndDate: '2026-12-31',
    });
    expect(formFromSchedule({ ...schedule, category: null, recurrenceEndDate: null }).categoryId).toBe('');
  });
  it('시간을 둘 다 비우면 종일(null)', () => {
    const input = toScheduleInput(formFromSchedule(schedule));
    expect(input).toEqual({ ...{ title: '회의', startDate: '2026-12-16', endDate: '2026-12-16' }, startTime: null, endTime: null, categoryId: 11, recurrence: 'weekly', recurrenceEndDate: '2026-12-31' });
  });
  it('시간 하나만 있으면 그대로 보내 서버가 거부한다', () => {
    const input = toScheduleInput({ ...formFromSchedule(schedule), startTime: '10:00' });
    expect(input.startTime).toBe('10:00');
    expect(input.endTime).toBeNull();
  });
  it('반복이 없으면 반복 종료일은 null, 제목은 공백을 자른다, 카테고리 미선택은 null', () => {
    const input = toScheduleInput({ ...formFromSchedule(schedule), title: '  회의  ', recurrence: 'none', categoryId: '' });
    expect(input).toMatchObject({ title: '회의', recurrenceEndDate: null, categoryId: null });
    expect(toScheduleInput({ ...formFromSchedule(schedule), recurrenceEndDate: '' }).recurrenceEndDate).toBeNull();
  });
});

describe('describeScheduleError', () => {
  it.each([
    ['SCHEDULE_TIME_PAIR_REQUIRED', 'time'],
    ['SCHEDULE_END_BEFORE_START', 'end'],
    ['SCHEDULE_OCCURRENCE_TOO_LONG', 'recurrence'],
    ['SCHEDULE_RECURRENCE_END_INVALID', 'recurrenceEnd'],
    ['SCHEDULE_CATEGORY_INVALID', 'category'],
    ['REQUEST_VALIDATION_FAILED', 'form'],
    ['SCHEDULE_FORBIDDEN', 'form'],
    ['NETWORK_ERROR', 'form'],
  ])('%s → %s 필드에 한국어 문구', (code, field) => {
    const d = describeScheduleError({ code, message: 'developer message' });
    expect(d.field).toBe(field);
    expect(d.message).toMatch(/[가-힣]/);
    expect(d.message).not.toContain('developer');
  });
  it('모르는 코드와 오류가 아닌 값은 일반 문구', () => {
    expect(describeScheduleError({ code: 'ZZZ' }).field).toBe('form');
    expect(describeScheduleError(undefined).message).toMatch(/다시 시도/);
  });
});
