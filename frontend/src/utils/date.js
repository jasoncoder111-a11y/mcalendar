// 날짜 유틸 (FE-06). 일자는 항상 'YYYY-MM-DD' 문자열, 시간은 'HH:mm' 문자열로 다룬다.
// 시간대 변환을 하지 않는다: 문자열을 숫자로 쪼개 UTC 달력 계산만 쓰므로 브라우저 시간대와 무관하다.
// (오늘 날짜만 todayString이 브라우저 로컬 시계를 쓴다. 상태 판단은 서버가 한국 시간으로 계산한다, PR-12)

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;

export const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

const pad = (n, len = 2) => String(n).padStart(len, '0');

// 'YYYY-MM-DD' → { year, month, day }. 형식이나 달력상 존재하지 않는 날짜(2026-02-30)면 null
export function parseDate(value) {
  if (typeof value !== 'string') return null;
  const m = DATE_RE.exec(value);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export const isValidDateString = (value) => parseDate(value) !== null;

export function formatDate(year, month, day) {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// 유효하지 않으면 오류를 던지는 parseDate
function mustParse(value) {
  const p = parseDate(value);
  if (!p) throw new RangeError(`올바르지 않은 날짜: ${value}`);
  return p;
}

// 'YYYY-MM-DD'를 UTC 자정 밀리초로
function toUtc(value) {
  const p = mustParse(value);
  return Date.UTC(p.year, p.month - 1, p.day);
}

function fromUtc(ms) {
  const d = new Date(ms);
  return formatDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

const DAY_MS = 86400000;

export const addDays = (value, days) => fromUtc(toUtc(value) + days * DAY_MS);

// 월 더하기. 해당 날짜가 없는 달은 말일로 맞춘다(12-31 + 2개월 → 02-28)
export function addMonths(value, months) {
  const { year, month, day } = mustParse(value);
  const index = year * 12 + (month - 1) + months;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return formatDate(y, m, Math.min(day, daysInMonth(y, m)));
}

// 앞이 빠르면 음수, 같으면 0, 늦으면 양수 (문자열 비교와 같지만 형식 오류를 걸러 준다)
export function compareDates(a, b) {
  const x = toUtc(a);
  const y = toUtc(b);
  return x === y ? 0 : x < y ? -1 : 1;
}

// b - a (일 수)
export const diffDays = (a, b) => Math.round((toUtc(b) - toUtc(a)) / DAY_MS);

// 0(일) ~ 6(토)
export const dayOfWeek = (value) => new Date(toUtc(value)).getUTCDay();
export const dayLabel = (value) => DAY_LABELS[dayOfWeek(value)];

export const startOfMonth = (value) => { const p = mustParse(value); return formatDate(p.year, p.month, 1); };
export const endOfMonth = (value) => { const p = mustParse(value); return formatDate(p.year, p.month, daysInMonth(p.year, p.month)); };

// 그 달의 첫날~말일. month는 1~12
export function monthRange(year, month) {
  return { from: formatDate(year, month, 1), to: formatDate(year, month, daysInMonth(year, month)) };
}

// 그 날짜가 속한 주의 첫날~끝날. weekStartsOn 0=일요일(기본, 스타일 가이드의 일요일 시작), 1=월요일
export function weekRange(value, weekStartsOn = 0) {
  const offset = (dayOfWeek(value) - weekStartsOn + 7) % 7;
  const from = addDays(value, -offset);
  return { from, to: addDays(from, 6) };
}

// 월 격자가 그리는 범위: 그 달 첫 주의 첫날 ~ 마지막 주의 끝날 (캘린더가 이 범위로 /occurrences를 부른다)
export function monthGridRange(year, month, weekStartsOn = 0) {
  const { from, to } = monthRange(year, month);
  return { from: weekRange(from, weekStartsOn).from, to: weekRange(to, weekStartsOn).to };
}

// 범위 안의 모든 날짜. 반복 호출이 잦으므로 범위가 뒤집히면 빈 배열
export function eachDay(from, to) {
  const out = [];
  for (let d = from; compareDates(d, to) <= 0; d = addDays(d, 1)) out.push(d);
  return out;
}

// 브라우저 로컬 시계 기준 오늘. now를 주입해 테스트한다
export function todayString(now = new Date()) {
  return formatDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

// 표시용: 'MM/DD'
export function formatMonthDay(value) {
  const p = parseDate(value);
  return p ? `${pad(p.month)}/${pad(p.day)}` : '';
}

// 표시용: 'HH:mm'. 'HH:mm:ss'가 오면 초를 버린다. 없거나 형식이 틀리면 빈 문자열
export function formatTime(value) {
  const m = typeof value === 'string' ? TIME_RE.exec(value) : null;
  return m ? `${m[1]}:${m[2]}` : '';
}

// 표시용 기간: 같은 날이면 '12/02', 다르면 '12/10~12/12'
export function formatDateSpan(startDate, endDate) {
  const s = formatMonthDay(startDate);
  const e = formatMonthDay(endDate);
  return !e || startDate === endDate ? s : `${s}~${e}`;
}

// 표시용 시간 범위: '10:00~11:00', 종일이면 '종일'
export function formatTimeSpan(startTime, endTime) {
  const s = formatTime(startTime);
  const e = formatTime(endTime);
  return s && e ? `${s}~${e}` : '종일';
}
