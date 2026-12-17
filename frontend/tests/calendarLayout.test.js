import { describe, expect, it } from 'vitest';
import {
  applyOptimisticMove, blockPosition, blockRange, buildMoveRequest, categoryInitial, chunk, dayBlocks, dayFromX, dropMinutes,
  groupByDay, isNoopMove, limitChips, minutesOfDay, minutesToTime, occurrenceKey, occurrencePath, parseCalendarQuery, resolveDrop,
  shiftDate, spanPosition, timeToMinutes, viewDays, viewRange, viewTitle,
} from '../src/utils/calendarLayout.js';

const occ = (over = {}) => ({
  scheduleId: 1, occurrenceStartDate: '2026-12-16', occurrenceEndDate: '2026-12-16', title: '회의', startTime: null, endTime: null,
  recurrence: 'none', category: { id: 1, name: '업무' }, owner: { id: 1, email: 'a@x.com' }, isOwn: true, isCompleted: false, status: 'not_started', ...over,
});

describe('URL 쿼리와 보기 범위', () => {
  it('잘못된 값은 월뷰·오늘로 대체한다', () => {
    expect(parseCalendarQuery('week', '2026-12-16', '2026-12-17')).toEqual({ view: 'week', date: '2026-12-16' });
    expect(parseCalendarQuery('year', '2026-02-30', '2026-12-17')).toEqual({ view: 'month', date: '2026-12-17' });
    expect(parseCalendarQuery(null, null, '2026-12-17')).toEqual({ view: 'month', date: '2026-12-17' });
  });

  it('월뷰는 달력에 보이는 주 전체, 주뷰는 일~토, 일뷰는 하루', () => {
    expect(viewRange('month', '2026-12-17')).toEqual({ from: '2026-11-29', to: '2027-01-02' });
    expect(viewRange('week', '2026-12-16')).toEqual({ from: '2026-12-13', to: '2026-12-19' });
    expect(viewRange('day', '2026-12-16')).toEqual({ from: '2026-12-16', to: '2026-12-16' });
    expect(viewDays('week', '2026-12-16')).toHaveLength(7);
    expect(viewDays('month', '2026-12-17')).toHaveLength(35);
  });

  it('이전·다음 이동: 월은 1일 기준이라 말일 보정이 쌓이지 않는다', () => {
    expect(shiftDate('month', '2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDate('month', '2026-03-31', -1)).toBe('2026-02-01');
    expect(shiftDate('week', '2026-12-16', 1)).toBe('2026-12-23');
    expect(shiftDate('day', '2026-12-01', -1)).toBe('2026-11-30');
  });

  it('제목', () => {
    expect(viewTitle('month', '2026-12-17')).toBe('2026년 12월');
    expect(viewTitle('week', '2026-12-16')).toBe('12/13~12/19');
    expect(viewTitle('day', '2026-12-16')).toBe('12/16(수)');
  });

  it('chunk', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});

describe('날짜별 배치', () => {
  it('여러 날 일정은 해당 날짜 모두에 들어가고 범위 밖은 잘린다', () => {
    const map = groupByDay([occ({ occurrenceStartDate: '2026-12-16', occurrenceEndDate: '2026-12-18' })], '2026-12-17', '2026-12-20');
    expect(Object.keys(map)).toEqual(['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
    expect(map['2026-12-17']).toHaveLength(1);
    expect(map['2026-12-18']).toHaveLength(1);
    expect(map['2026-12-19']).toHaveLength(0);
  });

  it('종일이 먼저, 그다음 시작시간·제목·id 순', () => {
    const a = occ({ scheduleId: 3, title: 'b', startTime: '14:00', endTime: '15:00' });
    const b = occ({ scheduleId: 2, title: 'c', startTime: '09:00', endTime: '10:00' });
    const c = occ({ scheduleId: 1, title: 'z' });
    const d = occ({ scheduleId: 4, title: 'a' });
    const e = occ({ scheduleId: 6, title: 'x', startTime: '09:00', endTime: '10:00' });
    const f = occ({ scheduleId: 5, title: 'x', startTime: '09:00', endTime: '10:00' });
    const map = groupByDay([a, b, c, d, e, f], '2026-12-16', '2026-12-16');
    expect(map['2026-12-16'].map((o) => o.scheduleId)).toEqual([4, 1, 2, 5, 6, 3]);
  });

  it('종료일자가 없어도 시작일자 하루로 본다', () => {
    const map = groupByDay([{ ...occ(), occurrenceEndDate: undefined }], '2026-12-16', '2026-12-16');
    expect(map['2026-12-16']).toHaveLength(1);
  });

  it('칸당 3개를 넘으면 +N', () => {
    expect(limitChips([1, 2, 3])).toEqual({ visible: [1, 2, 3], hidden: 0 });
    expect(limitChips([1, 2, 3, 4, 5])).toEqual({ visible: [1, 2, 3], hidden: 2 });
    expect(limitChips([1, 2], 1)).toEqual({ visible: [1], hidden: 1 });
  });

  it('여러 날 막대 위치', () => {
    const o = occ({ occurrenceStartDate: '2026-12-16', occurrenceEndDate: '2026-12-18' });
    expect(spanPosition(o, '2026-12-16')).toBe('start');
    expect(spanPosition(o, '2026-12-17')).toBe('middle');
    expect(spanPosition(o, '2026-12-18')).toBe('end');
    expect(spanPosition(occ(), '2026-12-16')).toBe('single');
    expect(spanPosition({ ...occ(), occurrenceEndDate: undefined }, '2026-12-16')).toBe('single');
  });

  it('키, 첫 글자, 열 경로(반복은 회차 날짜 포함)', () => {
    expect(occurrenceKey(occ())).toBe('1:2026-12-16');
    expect(categoryInitial('업무')).toBe('업');
    expect(categoryInitial('😀웃음')).toBe('😀');
    expect(categoryInitial(undefined)).toBe('');
    expect(occurrencePath(occ({ scheduleId: 7 }))).toBe('/schedules/7');
    expect(occurrencePath(occ({ scheduleId: 7, recurrence: 'weekly', occurrenceStartDate: '2026-12-09' }))).toBe('/schedules/7?occurrence=2026-12-09');
  });
});

describe('시간 블록', () => {
  it('시간 변환', () => {
    expect(timeToMinutes('10:30')).toBe(630);
    expect(timeToMinutes('10:30:15')).toBe(630);
    expect(timeToMinutes('25:00')).toBeNull();
    expect(timeToMinutes(null)).toBeNull();
    expect(minutesToTime(630)).toBe('10:30');
    expect(minutesToTime(-5)).toBe('00:00');
    expect(minutesToTime(5000)).toBe('23:59');
    expect(minutesOfDay(new Date(2026, 11, 17, 9, 5))).toBe(545);
  });

  it('10:00~11:00은 600~660분 → top 600px, 높이 60px', () => {
    expect(blockRange(occ({ startTime: '10:00', endTime: '11:00' }), '2026-12-16')).toEqual({ startMin: 600, endMin: 660 });
    expect(blockPosition(600, 660)).toEqual({ top: 600, height: 60 });
  });

  it('30분 미만은 30분 높이, 하루 끝을 넘지 않는다', () => {
    expect(blockPosition(600, 610)).toEqual({ top: 600, height: 30 });
    expect(blockPosition(1430, 1440).height).toBe(10);
    expect(blockPosition(600, 660, 40)).toEqual({ top: 400, height: 40 });
  });

  it('여러 날 시간 일정: 첫날은 시작~24:00, 중간은 하루, 끝날은 0:00~종료', () => {
    const o = occ({ occurrenceStartDate: '2026-12-16', occurrenceEndDate: '2026-12-18', startTime: '22:00', endTime: '02:00' });
    expect(blockRange(o, '2026-12-16')).toEqual({ startMin: 1320, endMin: 1440 });
    expect(blockRange(o, '2026-12-17')).toEqual({ startMin: 0, endMin: 1440 });
    expect(blockRange(o, '2026-12-18')).toEqual({ startMin: 0, endMin: 120 });
  });

  it('겹치는 블록은 열을 나누고 겹치지 않으면 따로 한 열', () => {
    const items = [
      occ({ scheduleId: 1, startTime: '10:00', endTime: '11:00' }),
      occ({ scheduleId: 2, startTime: '10:30', endTime: '11:30' }),
      occ({ scheduleId: 3, startTime: '10:00', endTime: '10:20' }),
      occ({ scheduleId: 4, startTime: '14:00', endTime: '15:00' }),
      occ({ scheduleId: 5 }), // 종일은 제외
    ];
    const blocks = dayBlocks(items, '2026-12-16');
    expect(blocks).toHaveLength(4);
    const byId = Object.fromEntries(blocks.map((b) => [b.occ.scheduleId, b]));
    expect(byId[1].cols).toBe(2);
    expect(byId[1].col).toBe(0);
    expect(byId[3].col).toBe(1);
    expect(byId[2].col).toBe(1); // 3번(10:00~10:30)이 끝난 열을 재사용
    expect(byId[4]).toMatchObject({ col: 0, cols: 1, top: 840, height: 60 });
    expect(byId[3].height).toBe(30); // 20분 → 최소 30분
  });

  it('앞 블록이 끝난 열은 재사용한다', () => {
    const blocks = dayBlocks([
      occ({ scheduleId: 1, startTime: '10:00', endTime: '12:00' }),
      occ({ scheduleId: 2, startTime: '10:00', endTime: '10:30' }),
      occ({ scheduleId: 3, startTime: '11:00', endTime: '11:30' }),
    ], '2026-12-16');
    const byId = Object.fromEntries(blocks.map((b) => [b.occ.scheduleId, b]));
    expect(byId[3].col).toBe(byId[2].col);
    expect(byId[1].cols).toBe(2);
  });

  it('끝시간이 없으면 시작과 같다고 보고 최소 높이', () => {
    const [b] = dayBlocks([occ({ startTime: '10:00', endTime: null })], '2026-12-16');
    expect(b.height).toBe(30);
  });
});

describe('드롭 좌표 → 날짜·시간', () => {
  it('가로 위치 → 열 번호', () => {
    expect(dayFromX(50, 0, 700, 7)).toBe(0);
    expect(dayFromX(350, 0, 700, 7)).toBe(3);
    expect(dayFromX(699, 0, 700, 7)).toBe(6);
    expect(dayFromX(-30, 0, 700, 7)).toBe(0);
    expect(dayFromX(900, 0, 700, 7)).toBe(6);
    expect(dayFromX(10, 0, 0, 7)).toBe(0);
    expect(dayFromX(10, 0, 100, 0)).toBe(0);
  });

  it('세로 위치 → 15분 스냅', () => {
    expect(dropMinutes(840, 0)).toBe(840); // 14:00
    expect(dropMinutes(847, 0)).toBe(840); // 7분 → 내림
    expect(dropMinutes(848, 0)).toBe(855); // 8분 → 올림
    expect(dropMinutes(900, 100, 20)).toBe(780); // 13:00 (스크롤 위치·잡은 지점 보정)
    expect(dropMinutes(-50, 0)).toBe(0);
    expect(dropMinutes(5000, 0)).toBe(1425);
    expect(dropMinutes(120, 0, 0, 120)).toBe(60); // 눈금 높이가 달라도 시간 단위
  });

  it('월뷰 드롭: 날짜만', () => {
    const o = occ({ occurrenceStartDate: '2026-12-16', occurrenceEndDate: '2026-12-17' });
    expect(resolveDrop({ occ: o, grabDate: '2026-12-16', dropDate: '2026-12-20' })).toEqual({ toDate: '2026-12-20' });
  });

  it('둘째 날을 잡아 놓으면 잡은 날짜가 놓은 날짜에 온다', () => {
    const o = occ({ occurrenceStartDate: '2026-12-16', occurrenceEndDate: '2026-12-17' });
    expect(resolveDrop({ occ: o, grabDate: '2026-12-17', dropDate: '2026-12-20' })).toEqual({ toDate: '2026-12-19' });
  });

  it('주뷰 드롭: 날짜와 시간, 종일 일정은 시간 없음', () => {
    const timed = occ({ startTime: '10:00', endTime: '11:00' });
    expect(resolveDrop({ occ: timed, grabDate: '2026-12-16', dropDate: '2026-12-17', timed: true, clientY: 830, gridTop: 0, grabOffsetY: 10 })).toEqual({ toDate: '2026-12-17', toTime: '13:45' });
    expect(resolveDrop({ occ: occ(), grabDate: '2026-12-16', dropDate: '2026-12-17', timed: true, clientY: 830 })).toEqual({ toDate: '2026-12-17' });
  });
});

describe('이동 요청과 낙관적 표시', () => {
  it('비반복은 from을 보내지 않고, 시간은 시간 일정에만', () => {
    expect(buildMoveRequest(occ(), { toDate: '2026-12-20' })).toEqual({ toStartDate: '2026-12-20' });
    expect(buildMoveRequest(occ({ startTime: '10:00', endTime: '11:00' }), { toDate: '2026-12-20', toTime: '14:00' })).toEqual({ toStartDate: '2026-12-20', toStartTime: '14:00' });
    expect(buildMoveRequest(occ(), { toDate: '2026-12-20', toTime: '14:00' })).toEqual({ toStartDate: '2026-12-20' });
  });

  it('반복은 끌어 온 회차의 날짜를 보낸다', () => {
    const o = occ({ recurrence: 'weekly', occurrenceStartDate: '2026-12-09', occurrenceEndDate: '2026-12-09' });
    expect(buildMoveRequest(o, { toDate: '2026-12-10' })).toEqual({ fromOccurrenceStartDate: '2026-12-09', toStartDate: '2026-12-10' });
  });

  it('제자리에 놓으면 이동 없음', () => {
    const o = occ({ startTime: '10:00', endTime: '11:00' });
    expect(isNoopMove(o, { toDate: '2026-12-16' })).toBe(true);
    expect(isNoopMove(o, { toDate: '2026-12-16', toTime: '10:00' })).toBe(true);
    expect(isNoopMove(o, { toDate: '2026-12-16', toTime: '10:15' })).toBe(false);
    expect(isNoopMove(o, { toDate: '2026-12-17' })).toBe(false);
  });

  it('낙관적 표시: 날짜 이동은 길이 유지, 시간 이동은 종료도 같이', () => {
    const multi = occ({ scheduleId: 1, occurrenceStartDate: '2026-12-16', occurrenceEndDate: '2026-12-17' });
    const other = occ({ scheduleId: 2 });
    const moved = applyOptimisticMove([multi, other], { key: occurrenceKey(multi), toDate: '2026-12-20' });
    expect(moved[0]).toMatchObject({ occurrenceStartDate: '2026-12-20', occurrenceEndDate: '2026-12-21' });
    expect(moved[1]).toBe(other);

    const timed = occ({ startTime: '10:00', endTime: '11:00' });
    const [t] = applyOptimisticMove([timed], { key: occurrenceKey(timed), toDate: '2026-12-16', toTime: '14:00' });
    expect(t).toMatchObject({ startTime: '14:00', endTime: '15:00', occurrenceEndDate: '2026-12-16' });

    const [over] = applyOptimisticMove([timed], { key: occurrenceKey(timed), toDate: '2026-12-16', toTime: '23:30' });
    expect(over).toMatchObject({ startTime: '23:30', endTime: '00:30', occurrenceEndDate: '2026-12-17' });
  });

  it('pending이 없으면 그대로', () => {
    const items = [occ()];
    expect(applyOptimisticMove(items, null)).toBe(items);
  });
});

import { miniCalendarWeeks } from '../src/utils/calendarLayout.js';
import { describe as d2, it as i2, expect as e2 } from 'vitest';

d2('miniCalendarWeeks (스타일 가이드 5.4)', () => {
  i2('2026년 12월은 5주이고 일요일 시작, 이전·다음 달 날짜는 inMonth가 false다', () => {
    const w = miniCalendarWeeks(2026, 12);
    e2(w).toHaveLength(5);
    e2(w[0][0]).toEqual({ date: '2026-11-29', inMonth: false });
    e2(w[0][2]).toEqual({ date: '2026-12-01', inMonth: true });
    e2(w[4][6]).toEqual({ date: '2027-01-02', inMonth: false });
    e2(w.every((r) => r.length === 7)).toBe(true);
  });
});
