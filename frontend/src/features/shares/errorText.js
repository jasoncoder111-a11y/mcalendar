// 공유 관련 서버 오류 코드 → 화면 문구 (순수 함수, 테스트 대상)
export const REASON_MAX = 200;

const TEXT = {
  SHARE_REQUEST_REASON_INVALID: `요청 이유는 1~${REASON_MAX}자로 입력해 주세요`,
  REQUEST_VALIDATION_FAILED: '입력한 내용을 다시 확인해 주세요 (이메일 형식, 이유 1~200자)',
  SHARE_REQUEST_OWNER_NOT_FOUND: '가입된 이메일이 아닙니다',
  SHARE_REQUEST_SELF: '자신에게는 요청할 수 없습니다',
  SHARE_REQUEST_ALREADY_PENDING: '이미 대기 중인 요청이 있습니다',
  SHARE_ALREADY_ACTIVE: '이미 일정을 공유받고 있는 상대입니다',
  SHARE_REQUEST_NOT_FOUND: '요청을 찾을 수 없습니다. 목록을 새로 불러옵니다',
  SHARE_REQUEST_FORBIDDEN: '이 요청을 처리할 권한이 없습니다',
  SHARE_REQUEST_ALREADY_PROCESSED: '이미 처리된 요청입니다. 목록을 새로 불러옵니다',
  SHARE_CATEGORY_REQUIRED: '카테고리를 하나 이상 선택해야 합니다',
  SHARE_CATEGORY_INVALID: '공유할 수 없는 카테고리가 포함되어 있습니다',
  SHARE_LAST_CATEGORY: '마지막 카테고리는 제외할 수 없습니다. 공유 중단을 이용하세요',
  SHARE_NOT_FOUND: '공유를 찾을 수 없습니다. 목록을 새로 불러옵니다',
  SHARE_FORBIDDEN: '이 공유를 변경할 권한이 없습니다',
  SHARE_ALREADY_ENDED: '이미 종료된 공유입니다. 목록을 새로 불러옵니다',
  NETWORK_ERROR: '서버에 연결할 수 없습니다. 잠시 뒤 다시 시도해 주세요',
};

export function shareErrorText(err) {
  return TEXT[err?.code] ?? err?.message ?? '요청을 처리하지 못했습니다';
}

// 이미 처리·종료되어 목록이 낡았음을 뜻하는 코드: 화면이 목록을 다시 불러온다
export function isStaleError(err) {
  return ['SHARE_REQUEST_ALREADY_PROCESSED', 'SHARE_REQUEST_NOT_FOUND', 'SHARE_NOT_FOUND', 'SHARE_ALREADY_ENDED'].includes(err?.code);
}

export const REQUEST_STATUS_LABEL = { pending: '대기', rejected: '거절됨', withdrawn: '철회됨', approved: '승인됨' };
export const requestStatusLabel = (status) => REQUEST_STATUS_LABEL[status] ?? status;

// 승인·변경 전 클라이언트 검사
export function validateRequestForm(email, reason) {
  if (!email.trim()) return '상대 이메일을 입력해 주세요';
  const len = [...reason.trim()].length;
  if (len < 1 || len > REASON_MAX) return TEXT.SHARE_REQUEST_REASON_INVALID;
  return '';
}

export function validateCategorySelection(ids) {
  return ids.length === 0 ? TEXT.SHARE_CATEGORY_REQUIRED : '';
}
