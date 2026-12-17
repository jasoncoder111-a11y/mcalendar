// 일정 화면 공통 상수·표시 도우미 (목록, 폼, 이후 캘린더가 함께 쓴다)
// 상태 값은 서버가 계산해 준 값을 그대로 라벨로만 바꾼다 (PR-12)

export const STATUS_LABELS = {
  not_started: '시작 전',
  in_progress: '진행 중',
  completed: '완료',
  overdue: '기한 경과',
};

// 필터 체크박스 순서 (WF 3.2: 시작전 진행중 완료 기한경과)
export const STATUS_ORDER = ['not_started', 'in_progress', 'completed', 'overdue'];

export const RECURRENCE_OPTIONS = [
  { value: 'none', label: '없음' },
  { value: 'daily', label: '매일' },
  { value: 'weekly', label: '매주' },
  { value: 'monthly', label: '매월' },
  { value: 'yearly', label: '매년' },
];

export const isRecurring = (schedule) => !!schedule && schedule.recurrence !== 'none';

// 소유자 표시: 자신은 '나', 그 외는 이메일 앞부분 (WF-02 카테고리 열)
export function ownerLabel(owner, isOwn) {
  if (isOwn) return '나';
  const email = owner?.email ?? '';
  const at = email.indexOf('@');
  return at > 0 ? email.slice(0, at) : email || '?';
}

// 목록 카테고리 열: '나/업무', 'B/업무'
export const categoryLabel = (schedule) => `${ownerLabel(schedule.owner, schedule.isOwn)}/${schedule.category?.name ?? ''}`;
