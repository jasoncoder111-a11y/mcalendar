// 카테고리 규칙 (BR-02, BR-03, Q-08). DB 없이 판정한다
export const CATEGORY_NAME_MAX_LENGTH = 30; // (제안) ck_categories_name_length와 같은 값

// BR-02: 한 사용자 안에서 이름은 중복될 수 없다. exceptId는 수정 대상 자신
export function hasDuplicateName(categories, name, exceptId = null) {
  return categories.some((c) => c.name === name && c.id !== exceptId);
}

// FR-03의 3번, BR-03: '기본'은 수정과 삭제를 할 수 없다
export const isProtectedCategory = (category) => category.isDefault === true;

// FR-03의 3~5번, Q-08, Q-12: 카테고리 삭제 판정. 위반이 없으면 null
// sharedCategoryCounts: 이 카테고리가 들어 있는 공유 중(active) 공유마다 그 공유의 카테고리 수
// FR-03의 4번('기본' 공유 중 경고)은 화면이 확인을 받는 절차이고 서버 거부 조건이 아니다 (U-09, 6-arch 5.8)
export function judgeCategoryDeletion({ category, sharedCategoryCounts }) {
  if (isProtectedCategory(category)) return 'CATEGORY_DEFAULT_IMMUTABLE'; // FR-03의 3번
  if (sharedCategoryCounts.some((n) => n <= 1)) return 'CATEGORY_SHARED_LAST'; // Q-12: 마지막이면 공유 중단 안내
  if (sharedCategoryCounts.length > 0) return 'CATEGORY_SHARED'; // Q-12: 공유에서 먼저 제외
  return null;
}
