// 카테고리 서버 오류 코드 → 화면 문구 (순수 함수, 테스트 대상)
export const CATEGORY_NAME_MAX = 30; // 서버 category.rules와 같은 값(제안)

const TEXT = {
  CATEGORY_NAME_DUPLICATE: '이미 있는 이름입니다',
  CATEGORY_DEFAULT_IMMUTABLE: "'기본' 카테고리는 수정하거나 삭제할 수 없습니다",
  CATEGORY_NOT_FOUND: '카테고리를 찾을 수 없습니다. 목록을 새로 불러옵니다',
  REQUEST_VALIDATION_FAILED: `카테고리 이름은 1~${CATEGORY_NAME_MAX}자로 입력해 주세요`,
  NETWORK_ERROR: '서버에 연결할 수 없습니다. 잠시 뒤 다시 시도해 주세요',
};

export function categoryErrorText(err) {
  return TEXT[err?.code] ?? err?.message ?? '요청을 처리하지 못했습니다';
}

// 이름 검사: 오류 문구를 돌려주고 통과하면 빈 문자열
export function validateCategoryName(name) {
  const len = [...name.trim()].length;
  if (len < 1 || len > CATEGORY_NAME_MAX) return TEXT.REQUEST_VALIDATION_FAILED;
  return '';
}

// 삭제 409 응답 → WF-10 안내 B 종류. 해당 없으면 null
export function sharedBlockKind(err) {
  if (err?.code === 'CATEGORY_SHARED_LAST') return 'last';
  if (err?.code === 'CATEGORY_SHARED') return 'shared';
  return null;
}

// '기본'이 어느 공유에든 들어 있으면 노출 경고 A가 필요하다 (shares: GET /shares?role=owner 응답)
export function isDefaultShared(shares) {
  return (shares ?? []).some((s) => (s.categories ?? []).some((c) => c.isDefault));
}
