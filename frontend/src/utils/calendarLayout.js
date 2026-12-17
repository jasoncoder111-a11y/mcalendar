// 캘린더 화면의 순수 계산 (FE-09~FE-11). DOM과 서버를 모른다.
// 상태와 회차는 서버 /occurrences 응답 그대로 쓰고 여기서 계산하지 않는다 (PR-12).
// 여기서 하는 일은 화면 배치뿐이다: 날짜별 칸 배치, 시간 블록 위치, 드롭 좌표 → 날짜·시간
import {
  addDays, addMonths, compareDates, dayLabel, diffDays, eachDay, formatMonthDay, isValidDateString, monthGridRange, parseDate,
  startOfMonth, weekRange,
} from './date.js';

export const VIEWS = ['month', 'week', 'day'];
export const VIEW_LABELS = { month: '월', week: '주', day: '일' };
export const MAX_CHIPS = 3; // 월뷰 한 칸에 보이는 칩 수. 넘으면 +N (스타일 가이드 5.6 (제안))
export const HOUR_HEIGHT = 60; // 시간 눈금 1시간 높이(px, 스타일 가이드 5.7)
export const MIN_BLOCK_MINUTES = 30; // 시간 블록 최소 높이 = 30분
export const SNAP_MINUTES = 15; // 드래그 시간 스냅 단위 (제안)
const DAY_MINUTES = 1440;

const pad = (n) => String(n).padStart(2, '0');

// ---------- URL 쿼리 / 보기 범위 ----------

// ?view=&date= 값 → 올바른 { view, date }. 잘못된 값은 월뷰·오늘로 대체한다
export function parseCalendarQuery(viewParam, dateParam, today) {
  return {
    view: VIEWS.includes(viewParam) ? viewParam : 'month',
    date: isValidDateString(dateParam) ? dateParam : today,
  };
}

// 서버에 물을 기간. 월뷰는 달력에 보이는 주 전체(monthGridRange)
export function viewRange(view, date) {
  if (view === 'week') return weekRange(date);
  if (view === 'day') return { from: date, to: date };
  const p = parseDate(date);
  return monthGridRange(p.year, p.month);
}

export const viewDays = (view, date) => {
  const { from, to } = viewRange(view, date);
  return eachDay(from, to);
};

// 이전(-1)·다음(+1). 월뷰는 1일로 맞춰 말일 보정이 쌓이지 않게 한다
export function shiftDate(view, date, direction) {
  if (view === 'week') return addDays(date, 7 * direction);
  if (view === 'day') return addDays(date, direction);
  return addMonths(startOfMonth(date), direction);
}

export function viewTitle(view, date) {
  if (view === 'week') {
    const { from, to } = weekRange(date);
    return `${formatMonthDay(from)}~${formatMonthDay(to)}`;
  }
  if (view === 'day') return `${formatMonthDay(date)}(${dayLabel(date)})`;
  const p = parseDate(date);
  return `${p.year}년 ${p.month}월`;
}

export function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

// ---------- 회차 항목 ----------

export const occurrenceKey = (o) => `${o.scheduleId}:${o.occurrenceStartDate}`;
export const isAllDay = (o) => !o.startTime;
export const isRecurringOccurrence = (o) => o.recurrence !== 'none';

// 첫 글자 아이콘 (한글·이모지 한 글자)
export const categoryInitial = (name) => Array.from(name ?? '').slice(0, 1).join('');

// 칩 선택 시 열 화면. 반복 일정은 그 회차만 완료하도록 occurrence를 붙인다 (FE-12)
export function occurrencePath(o) {
  return isRecurringOccurrence(o) ? `/schedules/${o.scheduleId}?occurrence=${o.occurrenceStartDate}` : `/schedules/${o.scheduleId}`;
}

function compareItems(a, b) {
  const aAll = isAllDay(a);
  const bAll = isAllDay(b);
  if (aAll !== bAll) return aAll ? -1 : 1; // 종일 먼저
  if (!aAll && a.startTime !== b.startTime) return a.startTime < b.startTime ? -1 : 1;
  if (a.title !== b.title) return a.title < b.title ? -1 : 1;
  return a.scheduleId - b.scheduleId;
}

// 여러 날 일정은 해당하는 모든 날짜에 넣는다 (FR-09의 1번). 범위 밖 날짜는 버린다
export function groupByDay(occurrences, from, to) {
  const map = {};
  for (const d of eachDay(from, to)) map[d] = [];
  for (const o of occurrences) {
    const end = o.occurrenceEndDate ?? o.occurrenceStartDate;
    const s = compareDates(o.occurrenceStartDate, from) < 0 ? from : o.occurrenceStartDate;
    const e = compareDates(end, to) > 0 ? to : end;
    for (let d = s; compareDates(d, e) <= 0; d = addDays(d, 1)) map[d].push(o);
  }
  for (const d of Object.keys(map)) map[d].sort(compareItems);
  return map;
}

// 칸에 보이는 칩과 +N
export function limitChips(items, max = MAX_CHIPS) {
  return items.length <= max ? { visible: items, hidden: 0 } : { visible: items.slice(0, max), hidden: items.length - max };
}

// 그 날짜에서 일정이 어느 부분인지: single | start | middle | end (여러 날 막대 모양용)
export function spanPosition(o, day) {
  const end = o.occurrenceEndDate ?? o.occurrenceStartDate;
  const first = day === o.occurrenceStartDate;
  const last = day === end;
  if (first && last) return 'single';
  if (first) return 'start';
  return last ? 'end' : 'middle';
}

// ---------- 시간 ----------

export function timeToMinutes(value) {
  const m = typeof value === 'string' ? /^([01]\d|2[0-3]):([0-5]\d)/.exec(value) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

// 0~1439 범위로 맞춰 'HH:mm'
export function minutesToTime(minutes) {
  const m = Math.min(Math.max(Math.round(minutes), 0), DAY_MINUTES - 1);
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

// 브라우저 시계의 하루 중 분 (현재 시각선용, 표시 전용)
export const minutesOfDay = (now = new Date()) => now.getHours() * 60 + now.getMinutes();

// 그 날짜에 차지하는 시간 범위. 여러 날이면 첫날은 시작~24:00, 끝날은 0:00~종료
export function blockRange(o, day) {
  const end = o.occurrenceEndDate ?? o.occurrenceStartDate;
  const startMin = day === o.occurrenceStartDate ? timeToMinutes(o.startTime) ?? 0 : 0;
  const endMin = day === end ? timeToMinutes(o.endTime) ?? startMin : DAY_MINUTES;
  return { startMin, endMin };
}

// 분 → 픽셀. 높이는 최소 30분, 하루 끝을 넘지 않는다
export function blockPosition(startMin, endMin, hourHeight = HOUR_HEIGHT) {
  const px = hourHeight / 60;
  const top = startMin * px;
  const length = Math.max(endMin - startMin, MIN_BLOCK_MINUTES);
  return { top, height: Math.min(length * px, DAY_MINUTES * px - top) };
}

// 그 날짜의 시간 일정 블록 위치와 겹침 열. 겹치는 블록은 폭을 나눈다
export function dayBlocks(items, day, hourHeight = HOUR_HEIGHT) {
  const blocks = items.filter((o) => !isAllDay(o)).map((occ) => {
    const { startMin, endMin } = blockRange(occ, day);
    return { occ, startMin, endMin: Math.max(endMin, startMin + MIN_BLOCK_MINUTES), col: 0, cols: 1 };
  });
  blocks.sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  let cluster = [];
  let clusterEnd = -1;
  let colEnds = [];
  const flush = () => {
    cluster.forEach((b) => { b.cols = colEnds.length; });
    cluster = [];
    colEnds = [];
    clusterEnd = -1;
  };
  for (const b of blocks) {
    if (cluster.length && b.startMin >= clusterEnd) flush();
    let col = colEnds.findIndex((end) => end <= b.startMin);
    if (col === -1) { col = colEnds.length; colEnds.push(0); }
    colEnds[col] = b.endMin;
    b.col = col;
    cluster.push(b);
    clusterEnd = Math.max(clusterEnd, b.endMin);
  }
  flush();

  return blocks.map((b) => ({ occ: b.occ, col: b.col, cols: b.cols, ...blockPosition(b.startMin, b.endMin, hourHeight) }));
}

// ---------- 드롭 좌표 → 날짜·시간 ----------

// 가로 위치 → 열 번호(0 ~ count-1). 범위를 벗어나면 가장자리 열
export function dayFromX(clientX, left, width, count) {
  if (!(width > 0) || count < 1) return 0;
  const index = Math.floor(((clientX - left) / width) * count);
  return Math.min(Math.max(index, 0), count - 1);
}

// 세로 위치 → 스냅된 시작 분. grabOffsetY는 블록을 잡은 지점의 블록 위쪽에서의 거리(블록 위쪽 모서리가 놓일 시각을 구한다)
export function dropMinutes(clientY, gridTop, grabOffsetY = 0, hourHeight = HOUR_HEIGHT, step = SNAP_MINUTES) {
  const raw = ((clientY - gridTop - grabOffsetY) * 60) / hourHeight;
  const snapped = Math.round(raw / step) * step;
  return Math.min(Math.max(snapped, 0), DAY_MINUTES - step);
}

// 놓은 지점 → 서버에 보낼 { toDate, toTime? }.
// 여러 날 일정은 잡은 날짜가 놓은 날짜에 오도록 시작일자를 계산한다(첫날을 잡으면 놓은 날짜가 곧 시작일자). 이동량 계산은 서버가 한다
export function resolveDrop({ occ, grabDate, dropDate, timed = false, clientY = 0, gridTop = 0, grabOffsetY = 0, hourHeight = HOUR_HEIGHT }) {
  const grabbedDays = diffDays(occ.occurrenceStartDate, grabDate);
  const out = { toDate: addDays(dropDate, -grabbedDays) };
  if (timed && !isAllDay(occ)) out.toTime = minutesToTime(dropMinutes(clientY, gridTop, grabOffsetY, hourHeight));
  return out;
}

// ---------- 이동 요청 / 낙관적 표시 ----------

// POST /schedules/{id}/move 본문. 반복 일정은 끌어 온 회차의 시작일자를 보낸다
export function buildMoveRequest(occ, { toDate, toTime }) {
  const body = { toStartDate: toDate };
  if (isRecurringOccurrence(occ)) body.fromOccurrenceStartDate = occ.occurrenceStartDate;
  if (toTime && !isAllDay(occ)) body.toStartTime = toTime;
  return body;
}

export const isNoopMove = (occ, { toDate, toTime }) =>
  toDate === occ.occurrenceStartDate && (!toTime || toTime === occ.startTime);

// 저장 응답을 기다리는 동안 끌어 온 칩만 새 위치에 그린다(길이 유지). 저장되면 서버 응답으로 다시 불러온다
export function applyOptimisticMove(items, pending) {
  if (!pending) return items;
  return items.map((o) => {
    if (occurrenceKey(o) !== pending.key) return o;
    const spanDays = diffDays(o.occurrenceStartDate, o.occurrenceEndDate ?? o.occurrenceStartDate);
    const next = { ...o, occurrenceStartDate: pending.toDate };
    const startMin = timeToMinutes(pending.toTime);
    if (startMin !== null && !isAllDay(o)) {
      const length = spanDays * DAY_MINUTES + (timeToMinutes(o.endTime) ?? 0) - (timeToMinutes(o.startTime) ?? 0);
      const endTotal = startMin + Math.max(length, 0);
      next.startTime = minutesToTime(startMin);
      next.endTime = minutesToTime(endTotal % DAY_MINUTES);
      next.occurrenceEndDate = addDays(pending.toDate, Math.floor(endTotal / DAY_MINUTES));
    } else {
      next.occurrenceEndDate = addDays(pending.toDate, spanDays);
    }
    return next;
  });
}

// 미니 달력(스타일 가이드 5.4): 그 달 격자를 7일씩 묶은 주 목록. 각 칸은 { date, inMonth }
export function miniCalendarWeeks(year, month) {
  const { from, to } = monthGridRange(year, month);
  const days = eachDay(from, to).map((date) => ({ date, inMonth: parseDate(date).month === month }));
  const weeks = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  return weeks;
}
