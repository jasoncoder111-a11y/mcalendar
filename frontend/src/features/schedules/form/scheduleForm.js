// WF-04 폼의 순수 로직: 초기값, 서버 요청 변환, 서버 오류 코드 → 필드·문구. 화면 없이 테스트한다
import { isValidDateString, todayString } from '../../../utils/date.js';

// 새 일정 초기값. date가 올바른 일자면 시작·종료 일자로, 아니면 오늘 (?date=YYYY-MM-DD, 캘린더의 날짜 선택 진입)
export function emptyForm({ date, today = todayString(), categoryId = '' } = {}) {
  const day = isValidDateString(date) ? date : today;
  return {
    title: '', startDate: day, endDate: day, startTime: '', endTime: '',
    categoryId: categoryId === '' ? '' : String(categoryId), recurrence: 'none', recurrenceEndDate: '',
  };
}

// 서버의 Schedule → 폼 값 (null은 빈 문자열로)
export function formFromSchedule(s) {
  return {
    title: s.title, startDate: s.startDate, endDate: s.endDate,
    startTime: s.startTime ?? '', endTime: s.endTime ?? '',
    categoryId: s.category ? String(s.category.id) : '',
    recurrence: s.recurrence, recurrenceEndDate: s.recurrenceEndDate ?? '',
  };
}

// 폼 값 → ScheduleInput. 시간을 둘 다 비우면 종일(null), 하나만 있으면 그대로 보내 서버가 거부한다(SCHEDULE_TIME_PAIR_REQUIRED)
// 반복이 없으면 반복 종료일은 항상 null. 카테고리를 고르지 않으면 null('기본')
export function toScheduleInput(v) {
  return {
    title: v.title.trim(),
    startDate: v.startDate,
    endDate: v.endDate,
    startTime: v.startTime || null,
    endTime: v.endTime || null,
    categoryId: v.categoryId === '' ? null : Number(v.categoryId),
    recurrence: v.recurrence,
    recurrenceEndDate: v.recurrence === 'none' ? null : v.recurrenceEndDate || null,
  };
}

// 서버 오류 코드 → 오류를 보여줄 자리(field)와 문구. 서버 message는 개발자용이라 화면에 쓰지 않는다 (PR-03)
// field: 'time' | 'end' | 'recurrence' | 'recurrenceEnd' | 'category' | 'form'(폼 전체)
const ERRORS = {
  SCHEDULE_TIME_PAIR_REQUIRED: ['time', '시작시간과 종료시간은 둘 다 입력하거나 둘 다 비워 주세요.'],
  SCHEDULE_END_BEFORE_START: ['end', '종료가 시작보다 빠를 수 없습니다. 같은 시각은 가능합니다.'],
  SCHEDULE_OCCURRENCE_TOO_LONG: ['recurrence', '한 회차의 길이가 반복 주기보다 깁니다. 기간이나 반복 주기를 바꿔 주세요.'],
  SCHEDULE_RECURRENCE_END_INVALID: ['recurrenceEnd', '반복 종료일은 시작일자보다 빠를 수 없고, 반복이 없으면 입력할 수 없습니다.'],
  SCHEDULE_CATEGORY_INVALID: ['category', '선택할 수 없는 카테고리입니다. 다시 선택해 주세요.'],
  REQUEST_VALIDATION_FAILED: ['form', '입력 형식을 확인해 주세요. 제목은 1~100자, 일자와 시간은 올바른 형식이어야 합니다.'],
  SCHEDULE_FORBIDDEN: ['form', '공유된 일정은 소유자만 변경할 수 있습니다.'],
  SCHEDULE_NOT_FOUND: ['form', '일정을 찾을 수 없습니다. 삭제되었거나 볼 수 없는 일정입니다.'],
  SCHEDULE_RECURRENCE_CONFIRM_REQUIRED: ['form', '반복 일정은 전체 적용 확인이 필요합니다.'],
  SCHEDULE_RECURRING: ['form', '반복 일정은 캘린더에서 회차를 선택해 완료 처리합니다.'],
  SCHEDULE_NOT_RECURRING: ['form', '반복 일정이 아니어서 회차 완료를 할 수 없습니다.'],
  SCHEDULE_NOT_OCCURRENCE: ['form', '실제 회차가 아닌 날짜입니다.'],
  NETWORK_ERROR: ['form', '서버에 연결할 수 없습니다. 연결을 확인한 뒤 다시 시도해 주세요.'],
};
const FALLBACK = ['form', '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'];

export function describeScheduleError(err) {
  const [field, message] = ERRORS[err?.code] ?? FALLBACK;
  return { field, message };
}
